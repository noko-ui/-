import { loadPosts, savePosts } from "./store.js";
import * as instagram from "./publishers/instagram.js";

// プラットフォームごとの自動投稿実装。X / TikTok は今後追加予定
// (X: API有料プランの判断待ち、TikTok: アプリ審査完了までは下書き投稿のみ)。
const PUBLISHERS = {
  instagram: (post) =>
    instagram.publishToInstagram({ caption: post.content, mediaUrls: post.mediaUrls }),
};

const MAX_ATTEMPTS = 3; // 自動リトライの上限(認証エラー等での無限リトライを防ぐ)

export const isAutoPublishable = (platform) => Boolean(PUBLISHERS[platform]);

// 対象プラットフォームへ順に投稿し、post を書き換えて返す(保存は呼び出し側)
export async function publishPost(post) {
  post.publishResults = post.publishResults || {};

  for (const platform of post.platforms || []) {
    const prev = post.publishResults[platform];
    if (prev?.status === "success") continue;
    if ((prev?.attempts || 0) >= MAX_ATTEMPTS) continue;
    const attempts = (prev?.attempts || 0) + 1;
    const at = new Date().toISOString();

    const publisher = PUBLISHERS[platform];
    if (!publisher) {
      post.publishResults[platform] = {
        status: "error", attempts: MAX_ATTEMPTS, at,
        error: "このプラットフォームの自動投稿は未対応です(手動で投稿してください)",
      };
      continue;
    }
    try {
      const result = await publisher(post);
      post.publishResults[platform] = { status: "success", attempts, at, mediaId: result.mediaId };
    } catch (err) {
      post.publishResults[platform] = { status: "error", attempts, at, error: err.message };
      console.error(`publish ${platform} failed (post ${post.id}):`, err.message);
    }
  }

  // 自動投稿対応の全プラットフォームが成功したら投稿済みへ
  const supported = (post.platforms || []).filter(isAutoPublishable);
  if (supported.length > 0 && supported.every((p) => post.publishResults[p]?.status === "success")) {
    post.status = "投稿済み";
  }
  post.updatedAt = new Date().toISOString();
  return post;
}

// 予定時刻の解釈: 日付のみ(旧データ)は朝9時とみなす
function dueTime(scheduledAt) {
  if (!scheduledAt) return null;
  const s = scheduledAt.includes("T") ? scheduledAt : `${scheduledAt}T09:00`;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

async function tick() {
  try {
    const posts = loadPosts();
    if (!posts) return;
    let changed = false;
    for (const post of posts) {
      if (post.status !== "予定") continue;
      if (!(post.platforms || []).some(isAutoPublishable)) continue;
      const due = dueTime(post.scheduledAt);
      if (due == null || due > Date.now()) continue;
      const before = JSON.stringify(post.publishResults || {}) + post.status;
      await publishPost(post);
      if (JSON.stringify(post.publishResults || {}) + post.status !== before) changed = true;
    }
    if (changed) savePosts(posts);
  } catch (err) {
    console.error("scheduler error:", err);
  }
}

export function startScheduler() {
  setInterval(tick, 60_000);
  tick();
}
