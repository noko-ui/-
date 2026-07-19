// ══════════════════════════════════════════════
// 定数
// ══════════════════════════════════════════════

export const PLATFORMS = [
  { id: "instagram", label: "Instagram", color: "#E1306C", emoji: "📸", tier: "general" },
  { id: "tiktok",    label: "TikTok",    color: "#69C9D0", emoji: "🎵", tier: "general" },
  { id: "threads",   label: "Threads",   color: "#a78bfa", emoji: "🧵", tier: "general" },
  { id: "facebook",  label: "Facebook",  color: "#1877F2", emoji: "📘", tier: "premium" },
  { id: "line",      label: "LINE",      color: "#06C755", emoji: "💬", tier: "premium" },
];

export const AUDIENCE_TIERS = [
  { id: "all",        label: "全年代",     desc: "子どもから社会人まで幅広く届ける",   color: "#e2e8f0", tier: "general", ageNote: "わかりやすく・普遍的なメッセージ" },
  { id: "elementary", label: "小中学生",   desc: "10代前半・繊細な自己形成期",         color: "#34d399", tier: "general", ageNote: "やさしい言葉・絵文字多め" },
  { id: "highschool", label: "高校生",     desc: "10代後半・アイデンティティの揺らぎ", color: "#60a5fa", tier: "general", ageNote: "共感重視・押しつけない" },
  { id: "college",    label: "大学生",     desc: "20代前半・社会への不安と自己探索",   color: "#f472b6", tier: "general", ageNote: "対等なトーン・知的好奇心" },
  { id: "adult",      label: "社会人",     desc: "20代以上・抑圧・自己否定を抱える方", color: "#a78bfa", tier: "general", ageNote: "落ち着いたトーン・実感重視" },
  { id: "premium",    label: "富裕層・財閥", desc: "クローズド・高品格",               color: "#fcd34d", tier: "premium", ageNote: "品格・信頼・非公開感" },
];

export const POST_TYPES = [
  { id: "awareness",  label: "認知",     icon: "🌊", color: "#818cf8", desc: "共感・気づきを届ける",     funnel: "awareness" },
  { id: "trust",      label: "信頼",     icon: "🤝", color: "#38bdf8", desc: "専門知識・実績を示す",     funnel: "trust" },
  { id: "cta",        label: "誘導",     icon: "🚪", color: "#fb7185", desc: "CTA・申し込みへ誘う",      funnel: "conversion" },
  { id: "branding",   label: "ブランディング", icon: "💎", color: "#fcd34d", desc: "世界観・日常を発信", funnel: "awareness" },
  { id: "seasonal",   label: "季節・イベント", icon: "🌸", color: "#4ade80", desc: "旬の話題・行事に乗る", funnel: "awareness" },
];

export const CONTENT_PILLARS = [
  { id: "divination", label: "🔮 占い",      desc: "気づきの入口",                  color: "#c084fc" },
  { id: "psychology", label: "🧠 心理・メンタル", desc: "専門性と共感",             color: "#67e8f9" },
  { id: "spiritual",  label: "✨ 統合",       desc: "スピリチュアル×カウンセリング", color: "#fcd34d" },
];

export const STATUS_META = {
  "下書き":   { color: "#8B5CF6", bg: "rgba(139,92,246,0.15)" },
  "予定":     { color: "#F59E0B", bg: "rgba(245,158,11,0.15)" },
  "投稿済み": { color: "#10B981", bg: "rgba(16,185,129,0.15)" },
};

// ターゲット×投稿タイプ推奨マトリクス
export const RECOMMENDATION_MATRIX = {
  all:        { awareness: "◎", trust: "○", cta: "△", branding: "◎", seasonal: "◎" },
  elementary: { awareness: "◎", trust: "○", cta: "×", branding: "◎", seasonal: "◎" },
  highschool: { awareness: "◎", trust: "○", cta: "△", branding: "◎", seasonal: "○" },
  college:    { awareness: "○", trust: "◎", cta: "○", branding: "○", seasonal: "○" },
  adult:      { awareness: "○", trust: "◎", cta: "◎", branding: "○", seasonal: "△" },
  premium:    { awareness: "△", trust: "◎", cta: "◎", branding: "◎", seasonal: "△" },
};

export const REC_COLOR = { "◎": "#4ade80", "○": "#fbbf24", "△": "#94a3b8", "×": "#f87171" };

export const INITIAL_POSTS = [
  {
    id: 1,
    title: "「助けて」が言えないあなたへ",
    content: "✨ 頑張りすぎているのに、なぜか誰にも言えない。\nそれはあなたが弱いからじゃない。\n\n今日のカードは「隠者」。\n一人で抱えてきた時間に、意味があります。\n\nあなたの星が、静かに道を照らしています🌙",
    platforms: ["instagram", "threads"],
    pillar: "divination",
    audience: "adult",
    postType: "awareness",
    status: "投稿済み",
    scheduledAt: "2026-05-01",
    note: "自己抑圧層への入口コンテンツ",
  },
  {
    id: 2,
    title: "自己卑下のパターンに気づく",
    content: "「どうせ私なんて」という言葉が頭に浮かぶとき。\n\nそれは事実ではなく、心が作り出した物語です。\n\n心理学では「自動思考」と呼びます。\n気づくことが、最初の一歩。\n\n📩 個別相談はプロフィールリンクから",
    platforms: ["instagram", "facebook", "threads"],
    pillar: "psychology",
    audience: "college",
    postType: "trust",
    status: "予定",
    scheduledAt: "2026-05-12",
    note: "心理軸・信頼構築フェーズ",
  },
  {
    id: 3,
    title: "【富裕層向け】魂の使命と家系の重圧",
    content: "財閥・名家に生まれることは、祝福であると同時に、見えない鎖でもあります。\n\n占星術と心理療法を統合したセッションで、「自分の人生」を取り戻しませんか。\n\n完全非公開・完全紹介制",
    platforms: ["facebook", "line"],
    pillar: "spiritual",
    audience: "premium",
    postType: "cta",
    status: "下書き",
    scheduledAt: "",
    note: "財閥・富裕層向けクローズド誘導",
  },
  {
    id: 4,
    title: "学校がつらいと感じているきみへ",
    content: "うまく言葉にできなくても、大丈夫。\n\n「なんかしんどい」という気持ちは、本物だよ。\n\n星のカードがこう言っている→「あなたはもう、十分やっている」🌟",
    platforms: ["instagram", "tiktok"],
    pillar: "divination",
    audience: "elementary",
    postType: "awareness",
    status: "下書き",
    scheduledAt: "",
    note: "小中学生向け。共感ファースト",
  },
  {
    id: 5,
    title: "受験・就活の重圧と自己否定",
    content: "「自分だけ遅れている気がする」\nその感覚、一人で抱えてない？\n\n今日の満月は、手放しのサイン。\n比べることをやめると、本当の自分の声が聞こえてくる。\n\n🌕 ストーリーで個別相談受付中",
    platforms: ["instagram", "tiktok", "threads"],
    pillar: "divination",
    audience: "highschool",
    postType: "branding",
    status: "予定",
    scheduledAt: "2026-05-15",
    note: "高校生向け。受験期のブランディング",
  },
];

// 自動投稿(予約投稿・今すぐ投稿)に対応済みのプラットフォーム。
// サーバ側の実装は server/scheduler.js の PUBLISHERS を参照
export const AUTO_PUBLISH_PLATFORMS = ["instagram"];
