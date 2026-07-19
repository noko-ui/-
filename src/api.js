// バックエンド(/api/*)経由でClaude APIを呼び出すクライアント。
// APIキーはサーバ側の環境変数にのみ置き、ブラウザには露出させない。

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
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
