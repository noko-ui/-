// バックエンド(/api/*)経由でClaude APIを呼び出すクライアント。
// APIキーはサーバ側の環境変数にのみ置き、ブラウザには露出させない。

async function request(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

const post = (path, body) => request("POST", path, body);

// ── 投稿データの同期 ──

// サーバから投稿一覧を取得 → { posts, fromFile }
export function fetchPosts() {
  return request("GET", "/api/posts");
}

// 投稿一覧をサーバへ保存
export function savePostsToServer(posts) {
  return request("PUT", "/api/posts", { posts });
}

// 今すぐ投稿(選択中プラットフォームへ即時投稿) → { post }
export function publishNow(id) {
  return post(`/api/posts/${id}/publish`);
}

// ── メディア / カルーセル ──

// ファイル(またはBlob)をアップロード → { url }
export async function uploadMedia(fileOrBlob, filename) {
  const fd = new FormData();
  fd.append("file", fileOrBlob, filename);
  const res = await fetch("/api/media", { method: "POST", body: fd });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// 本文からカルーセルのスライド構成を生成 → { slides: [{kind, heading, body}] }
export function generateCarousel({ title, content, audience, pillar, postType }) {
  return post("/api/generate-carousel", { title, content, audience, pillar, postType });
}

// 本文のみ生成(タイトルあり) → 文字列を返す
export async function generatePost({ title, pillar, audience, postType }) {
  const data = await post("/api/generate-post", { title, pillar, audience, postType });
  return data.content;
}

// タイトル・本文・メモを丸ごと生成 → { title, content, note }
export function generateFullPost({ audience, pillar, postType }) {
  return post("/api/generate-full-post", { audience, pillar, postType });
}

// Suno用プロンプト + TikTok素材を生成 → sunoオブジェクト
export function generateSunoTikTok(postData) {
  const { title, content, pillar, audience, postType } = postData;
  return post("/api/generate-suno", { post: { title, content, pillar, audience, postType } });
}
