// Instagram Graph API (コンテンツ公開API) で投稿する。
// 前提: Instagramビジネス/クリエイターアカウント + Facebookページ連携 +
//       .env に IG_USER_ID / IG_ACCESS_TOKEN を設定。
// メディアはInstagram側が取得できる「公開URL」である必要がある。

const GRAPH = "https://graph.facebook.com/v21.0";

export function isConfigured() {
  return Boolean(process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN);
}

const isVideo = (url) => /\.(mp4|mov|m4v)(\?|$)/i.test(url);

// アップロードしたメディア(/media/...)はサーバの公開URLに解決する。
// Instagram側がURLへ取りに来るため、インターネットから到達できる必要がある。
function toPublicUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  const base = process.env.PUBLIC_BASE_URL;
  if (!base) {
    throw new Error(
      "アップロードしたメディアを投稿するには、サーバの公開URLを .env の PUBLIC_BASE_URL に設定してください(Instagramがメディアを取得しに来るため)"
    );
  }
  return new URL(url, base).toString();
}

async function graphRequest(method, pathname, params) {
  const token = { access_token: process.env.IG_ACCESS_TOKEN };
  const url = new URL(`${GRAPH}/${pathname}`);
  const options = { method };
  if (method === "GET") {
    Object.entries({ ...params, ...token }).forEach(([k, v]) => url.searchParams.set(k, v));
  } else {
    options.headers = { "Content-Type": "application/x-www-form-urlencoded" };
    options.body = new URLSearchParams({ ...params, ...token });
  }
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Graph API エラー (HTTP ${res.status})`);
  }
  return data;
}

// 動画コンテナは処理完了(FINISHED)まで公開できないためポーリングする
async function waitUntilReady(creationId) {
  for (let i = 0; i < 30; i++) {
    const { status_code } = await graphRequest("GET", creationId, { fields: "status_code" });
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR") throw new Error("Instagram側でメディアの処理に失敗しました");
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("メディア処理が完了しませんでした(タイムアウト)");
}

export async function publishToInstagram({ caption, mediaUrls }) {
  if (!isConfigured()) {
    throw new Error("Instagram未接続です。.env に IG_USER_ID / IG_ACCESS_TOKEN を設定してください");
  }
  const urls = (mediaUrls || []).filter(Boolean).map(toPublicUrl);
  if (urls.length === 0) {
    throw new Error("Instagram投稿には画像/動画が必要です(投稿フォームでアップロードまたはURLを入力)");
  }
  const igUser = process.env.IG_USER_ID;

  let creationId;
  if (urls.length === 1) {
    // 単一メディア: 画像 or リール動画
    const url = urls[0];
    const params = isVideo(url)
      ? { media_type: "REELS", video_url: url, caption }
      : { image_url: url, caption };
    const { id } = await graphRequest("POST", `${igUser}/media`, params);
    if (isVideo(url)) await waitUntilReady(id);
    creationId = id;
  } else {
    // 複数メディア: カルーセル(画像スライド、最大10枚)
    const children = [];
    for (const url of urls.slice(0, 10)) {
      const params = isVideo(url)
        ? { media_type: "VIDEO", video_url: url, is_carousel_item: "true" }
        : { image_url: url, is_carousel_item: "true" };
      const { id } = await graphRequest("POST", `${igUser}/media`, params);
      if (isVideo(url)) await waitUntilReady(id);
      children.push(id);
    }
    const { id } = await graphRequest("POST", `${igUser}/media`, {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption,
    });
    creationId = id;
  }

  const { id: mediaId } = await graphRequest("POST", `${igUser}/media_publish`, {
    creation_id: creationId,
  });
  return { mediaId };
}
