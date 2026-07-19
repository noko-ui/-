import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import Anthropic from "@anthropic-ai/sdk";
import { AUDIENCE_TIERS, POST_TYPES, CONTENT_PILLARS, INITIAL_POSTS } from "../shared/constants.js";
import { loadPosts, savePosts } from "./store.js";
import { publishPost, startScheduler } from "./scheduler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-4-8";

const client = new Anthropic();
const app = express();
app.use(express.json());

const findAudience = (id) => AUDIENCE_TIERS.find((a) => a.id === id);
const findPillar = (id) => CONTENT_PILLARS.find((p) => p.id === id);
const findPostType = (id) => POST_TYPES.find((p) => p.id === id);

// ══════════════════════════════════════════════
// メディアアップロード
// ══════════════════════════════════════════════

const MEDIA_DIR = path.join(__dirname, "..", "data", "media");

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      cb(null, MEDIA_DIR);
    },
    filename: (_req, file, cb) => {
      // 元のファイル名は使わず、拡張子だけ引き継いで安全な名前を振る
      const ext = (path.extname(file.originalname) || "").toLowerCase().slice(0, 10);
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext || ".bin"}`);
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, /^(image|video)\//.test(file.mimetype));
  },
});

app.post("/api/media", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "ファイルがありません(画像/動画のみアップロード可)" });
  res.json({ url: `/media/${req.file.filename}` });
});

app.use("/media", express.static(MEDIA_DIR));

// ══════════════════════════════════════════════
// 投稿データ (サーバ側ストレージ + 予約投稿)
// ══════════════════════════════════════════════

app.get("/api/posts", (_req, res) => {
  const posts = loadPosts();
  if (posts) return res.json({ posts, fromFile: true });
  // 未初期化: 初期データを返す(フロント側で旧localStorageデータの引き継ぎ判断をする)
  res.json({ posts: INITIAL_POSTS, fromFile: false });
});

app.put("/api/posts", (req, res) => {
  const { posts } = req.body;
  if (!Array.isArray(posts)) return res.status(400).json({ error: "posts は配列で送ってください" });
  savePosts(posts);
  res.json({ ok: true });
});

// 今すぐ投稿(手動実行)。失敗済みプラットフォームは再試行できるようリトライ回数をリセット
app.post("/api/posts/:id/publish", async (req, res, next) => {
  try {
    const posts = loadPosts() || [];
    const post = posts.find((p) => String(p.id) === req.params.id);
    if (!post) return res.status(404).json({ error: "投稿が見つかりません(保存してから実行してください)" });
    for (const r of Object.values(post.publishResults || {})) {
      if (r.status === "error") r.attempts = 0;
    }
    await publishPost(post);
    savePosts(posts);
    res.json({ post });
  } catch (err) {
    next(err);
  }
});

const GENERATION_RULES = `生成ルール:
- 自己否定・抑圧・「助けて」が言えない人が「これは私のことだ」と感じられる言葉を使う
- 投稿種別「認知」→共感・気づきを優先し、強い行動喚起はしない
- 投稿種別「信頼」→専門用語を1つ自然に使い、知識の深さを示す
- 投稿種別「誘導」→最後に明確なCTAを1行添える
- 投稿種別「ブランディング」→世界観・雰囲気を大切にする
- 投稿種別「季節・イベント」→旬の話題と内面テーマを結びつける
- 小中学生向け：ひらがな多め・やさしい言葉・絵文字多め
- 富裕層向け：品格ある表現・絵文字は最小限
- 本文は150〜250文字程度`;

function firstText(response) {
  const block = response.content.find((b) => b.type === "text");
  return block ? block.text : "";
}

// ── 本文のみ生成(タイトルあり) ──
app.post("/api/generate-post", async (req, res, next) => {
  try {
    const { title, pillar, audience, postType } = req.body;
    if (!title) return res.status(400).json({ error: "title は必須です" });
    const au = findAudience(audience);
    const pl = findPillar(pillar);
    const pt = findPostType(postType);

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      messages: [{
        role: "user",
        content: `あなたは占い・スピリチュアル×心理カウンセリングのSNSクリエイターです。
以下の条件でSNS投稿文を生成してください。

【テーマ】${title}
【コンテンツ軸】${pl?.label}（${pl?.desc}）
【ターゲット】${au?.label}（${au?.desc}）
【投稿種別】${pt?.label}（${pt?.desc}）
【文体ガイド】${au?.ageNote}

${GENERATION_RULES}

投稿文のみ返してください。説明不要。`,
      }],
    });
    res.json({ content: firstText(response) });
  } catch (err) {
    next(err);
  }
});

// ── タイトル・本文・メモを丸ごと生成 ──
app.post("/api/generate-full-post", async (req, res, next) => {
  try {
    const { audience, pillar, postType } = req.body;
    const au = findAudience(audience);
    const pl = findPillar(pillar);
    const pt = findPostType(postType);

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "投稿タイトル(20字以内)" },
              content: { type: "string", description: "本文(150〜250字)" },
              note: { type: "string", description: "制作メモ・狙い(30字以内)" },
            },
            required: ["title", "content", "note"],
            additionalProperties: false,
          },
        },
      },
      messages: [{
        role: "user",
        content: `あなたは占い・スピリチュアル×心理カウンセリングのSNSクリエイターです。
以下の戦略設定に基づいて、SNS投稿を丸ごと1件生成してください。

【コンテンツ軸】${pl?.label}（${pl?.desc}）
【ターゲット】${au?.label}（${au?.desc}）
【投稿種別】${pt?.label}（${pt?.desc}）
【文体ガイド】${au?.ageNote}

${GENERATION_RULES}`,
      }],
    });
    res.json(JSON.parse(firstText(response)));
  } catch (err) {
    next(err);
  }
});

// ── Suno用プロンプト + TikTok投稿素材を生成 ──
app.post("/api/generate-suno", async (req, res, next) => {
  try {
    const { post } = req.body;
    if (!post?.title || !post?.content) {
      return res.status(400).json({ error: "post.title / post.content は必須です" });
    }
    const au = findAudience(post.audience);
    const pl = findPillar(post.pillar);
    const pt = findPostType(post.postType);

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              songTitle: { type: "string", description: "Sunoの「Song Title」欄に貼る曲名。歌詞の内容・世界観を表す日本語タイトル(15字以内)" },
              sunoStyle: { type: "string", description: "Sunoの「Style of Music」欄に貼る英語プロンプト。ジャンル・ムード・テンポ感・ボーカル・楽器を具体的に" },
              sunoLyrics: { type: "string", description: "Sunoの歌詞欄に貼る日本語歌詞。[Verse] [Chorus] などの構造タグ付き。TikTok用に60秒尺想定で短めに" },
              styleInfluence: { type: "integer", description: "「スタイルの影響」スライダー推奨値(0〜100)。0〜33=safe zone、34〜66=expected result、67〜100=chaos mode。富裕層・信頼系は低め、若年層・認知系はやや高め" },
              styleInfluenceReason: { type: "string", description: "その値を推奨する理由を1文で" },
              weirdness: { type: "integer", description: "「奇抜さ」スライダー推奨値(0〜100)。0〜33=loose、34〜66=moderate、67〜100=strong。ターゲットに合わせる" },
              weirdnessReason: { type: "string", description: "その値を推奨する理由を1文で" },
              tiktokCaption: { type: "string", description: "TikTokのキャプション。100字以内。冒頭1行で強いフックを作る" },
              hashtags: { type: "array", items: { type: "string" }, description: "日本語ハッシュタグ8〜12個。占い/スピリチュアル/メンタル系＋ターゲット層に刺さるタグを混ぜる" },
              videoIdea: { type: "string", description: "動画構成案を1〜2文で(テキストオーバーレイの内容・映像の雰囲気など)" },
            },
            required: [
              "songTitle", "sunoStyle", "sunoLyrics",
              "styleInfluence", "styleInfluenceReason",
              "weirdness", "weirdnessReason",
              "tiktokCaption", "hashtags", "videoIdea",
            ],
            additionalProperties: false,
          },
        },
      },
      messages: [{
        role: "user",
        content: `あなたは音楽×SNSショート動画のクリエイティブディレクターです。
以下のSNS投稿をもとに、①Suno（AI作曲サービス）に貼り付ける素材と、②TikTok投稿用の素材を生成してください。

【投稿タイトル】${post.title}
【投稿本文】
${post.content}
【ターゲット】${au?.label}（${au?.desc}）
【投稿種別】${pt?.label}（${pt?.desc}）
【コンテンツ軸】${pl?.label}
【文体ガイド】${au?.ageNote}`,
      }],
    });
    res.json(JSON.parse(firstText(response)));
  } catch (err) {
    next(err);
  }
});

// ── カルーセル(画像スライド)の構成を生成 ──
app.post("/api/generate-carousel", async (req, res, next) => {
  try {
    const { title, content, audience, pillar, postType } = req.body;
    if (!content) return res.status(400).json({ error: "content は必須です" });
    const au = findAudience(audience);
    const pl = findPillar(pillar);
    const pt = findPostType(postType);

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              slides: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    kind: { type: "string", enum: ["cover", "body", "cta"], description: "cover=1枚目のフック、body=中間スライド、cta=最終スライド" },
                    heading: { type: "string", description: "見出し。15字以内のパンチライン" },
                    body: { type: "string", description: "スライド本文。60字以内、読みやすい位置に改行(\\n)を入れる。coverは補足の一言(20字以内)" },
                  },
                  required: ["kind", "heading", "body"],
                  additionalProperties: false,
                },
              },
            },
            required: ["slides"],
            additionalProperties: false,
          },
        },
      },
      messages: [{
        role: "user",
        content: `あなたは占い・スピリチュアル×心理カウンセリングのSNSクリエイターです。
以下のSNS投稿を、Instagramカルーセル(画像スライド)用に再構成してください。

【投稿タイトル】${title || "(なし)"}
【投稿本文】
${content}
【ターゲット】${au?.label}（${au?.desc}）
【コンテンツ軸】${pl?.label}
【投稿種別】${pt?.label}
【文体ガイド】${au?.ageNote}

構成ルール:
- 5枚構成: 1枚目(kind=cover)=スクロールを止める悩みの提示フック、2〜4枚目(kind=body)=共感→気づき→まとめ、5枚目(kind=cta)=行動喚起
- 「これは私のことだ」と感じさせる言葉を使う
- CTAはターゲットに合わせる(小中高生には押し付けない・選択肢を示す。誘導が不適切な層なら保存や共有を促す)
- スライドは画像として表示されるため、1枚あたりの文字量は少なく`,
      }],
    });
    res.json(JSON.parse(firstText(response)));
  } catch (err) {
    next(err);
  }
});

// ── エラーハンドラ ──
app.use((err, req, res, _next) => {
  if (err instanceof Anthropic.AuthenticationError) {
    return res.status(500).json({ error: "APIキーが無効です。ANTHROPIC_API_KEY を確認してください" });
  }
  if (/authentication method/i.test(err.message || "")) {
    return res.status(500).json({ error: "APIキーが未設定です。.env に ANTHROPIC_API_KEY を設定してください" });
  }
  if (err instanceof Anthropic.RateLimitError) {
    return res.status(429).json({ error: "レート制限に達しました。しばらく待って再試行してください" });
  }
  if (err instanceof Anthropic.APIError) {
    console.error("Anthropic API error:", err.status, err.message);
    return res.status(502).json({ error: `生成に失敗しました (${err.status})` });
  }
  console.error(err);
  res.status(500).json({ error: "サーバエラーが発生しました" });
});

// 本番はビルド済みフロントエンドを配信
if (process.env.NODE_ENV === "production") {
  const dist = path.join(__dirname, "..", "dist");
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

startScheduler();

app.listen(PORT, () => {
  console.log(`Creator SNS Studio server listening on http://localhost:${PORT}`);
});
