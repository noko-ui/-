import { useState, useMemo, useEffect } from "react";
import {
  PLATFORMS,
  AUDIENCE_TIERS,
  POST_TYPES,
  CONTENT_PILLARS,
  STATUS_META,
  RECOMMENDATION_MATRIX,
  REC_COLOR,
  INITIAL_POSTS,
  AUTO_PUBLISH_PLATFORMS,
} from "../shared/constants.js";
import {
  generatePost,
  generateFullPost,
  generateSunoTikTok,
  fetchPosts,
  savePostsToServer,
  publishNow,
  uploadMedia,
  generateCarousel,
} from "./api.js";
import { renderSlide } from "./carousel.js";

// ══════════════════════════════════════════════
// メインコンポーネント
// ══════════════════════════════════════════════
const STORAGE_KEY = "sns-studio-posts";

// 旧バージョン(localStorage保存)のデータ。サーバ未初期化時の引き継ぎに使う
function loadLocalPosts() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // 壊れたデータは無視
  }
  return null;
}

export default function App() {
  const [posts, setPosts] = useState([]);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState("list");
  const [activeTab, setActiveTab] = useState("posts");
  const [selected, setSelected] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [filters, setFilters] = useState({ status: "すべて", audience: "すべて", postType: "すべて", pillar: "すべて" });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFullLoading, setAiFullLoading] = useState(false);
  const [aiStep, setAiStep] = useState("");
  const [sunoLoading, setSunoLoading] = useState(false);
  const [publishLoading, setPublishLoading] = useState(false);
  const [carouselSlides, setCarouselSlides] = useState([]);
  const [carouselPreviews, setCarouselPreviews] = useState([]);
  const [carouselLoading, setCarouselLoading] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [toast, setToast] = useState(null);
  const [matrixAudience, setMatrixAudience] = useState("adult");

  function emptyForm() {
    return { title: "", content: "", platforms: [], mediaUrls: [], pillar: "divination", audience: "adult", postType: "awareness", status: "下書き", scheduledAt: "", note: "" };
  }

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2800); };

  // ── 起動時: サーバから投稿をロード(未初期化なら旧localStorageデータを引き継ぐ) ──
  useEffect(() => {
    (async () => {
      try {
        const { posts: serverPosts, fromFile } = await fetchPosts();
        if (fromFile) {
          setPosts(serverPosts);
        } else {
          const migrated = loadLocalPosts() ?? serverPosts;
          setPosts(migrated);
          await savePostsToServer(migrated);
        }
      } catch (e) {
        console.error("Server load error:", e);
        setPosts(loadLocalPosts() ?? INITIAL_POSTS);
        showToast("サーバに接続できません(ローカル表示中)");
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── posts変更時: サーバへ自動保存(localStorageはバックアップ) ──
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
    } catch {
      // localStorageが使えない環境でもサーバ保存があるので無視
    }
    savePostsToServer(posts).catch((e) => console.error("Server save error:", e));
  }, [posts, ready]);

  // ── 一覧表示中は60秒ごとに予約投稿の実行結果を取り込む ──
  useEffect(() => {
    if (!ready || activeTab !== "posts" || view !== "list") return;
    const id = setInterval(async () => {
      try {
        const { posts: serverPosts, fromFile } = await fetchPosts();
        if (fromFile) {
          setPosts((prev) =>
            JSON.stringify(prev) === JSON.stringify(serverPosts) ? prev : serverPosts
          );
        }
      } catch {
        // オフライン時は無視
      }
    }, 60_000);
    return () => clearInterval(id);
  }, [ready, activeTab, view]);

  const filtered = useMemo(() => posts.filter(p =>
    (filters.status   === "すべて" || p.status   === filters.status) &&
    (filters.audience === "すべて" || p.audience === filters.audience) &&
    (filters.postType === "すべて" || p.postType === filters.postType) &&
    (filters.pillar   === "すべて" || p.pillar   === filters.pillar)
  ), [posts, filters]);

  // 統計
  const stats = useMemo(() => {
    const byAudience = {};
    const byType = {};
    AUDIENCE_TIERS.forEach(a => { byAudience[a.id] = posts.filter(p => p.audience === a.id).length; });
    POST_TYPES.forEach(t => { byType[t.id] = posts.filter(p => p.postType === t.id).length; });
    return { byAudience, byType };
  }, [posts]);

  const clearCarousel = () => { setCarouselSlides([]); setCarouselPreviews([]); };
  const openNew  = () => { setForm(emptyForm()); setIsEditing(false); clearCarousel(); setView("form"); };
  const openEdit = (p) => { setForm({ ...p }); setIsEditing(true); clearCarousel(); setView("form"); };
  const openDetail = (p) => { setSelected(p); setView("detail"); };

  const save = () => {
    if (!form.title.trim() || !form.content.trim()) { showToast("タイトルと本文を入力してください"); return; }
    const now = new Date().toISOString();
    if (isEditing) {
      setPosts(posts.map(p => p.id === form.id ? { ...form, updatedAt: now } : p));
      showToast("更新・保存しました ✅");
    } else {
      setPosts([...posts, { ...form, id: Date.now(), createdAt: now, updatedAt: now }]);
      showToast("保存しました ✨");
    }
    setView("list");
  };

  const del = (id) => { setPosts(posts.filter(p => p.id !== id)); setView("list"); showToast("削除しました"); };

  const togglePlatform = (id) => {
    setForm(f => ({ ...f, platforms: f.platforms.includes(id) ? f.platforms.filter(p => p !== id) : [...f.platforms, id] }));
  };

  const handleAI = async () => {
    if (!form.title.trim()) { showToast("タイトルを入力してください"); return; }
    setAiLoading(true);
    try {
      const text = await generatePost(form);
      setForm(f => ({ ...f, content: text }));
      showToast("AIが生成しました ✨");
    } catch { showToast("生成に失敗しました"); }
    setAiLoading(false);
  };

  // タイトル・本文・メモを全自動生成
  const handleFullAI = async () => {
    setAiFullLoading(true);
    setAiStep("ターゲット・軸・種別を分析中…");
    try {
      await new Promise(r => setTimeout(r, 400));
      setAiStep("タイトルと投稿テーマを考案中…");
      const result = await generateFullPost(form);
      setAiStep("本文を執筆中…");
      await new Promise(r => setTimeout(r, 300));
      setForm(f => ({
        ...f,
        title:   result.title   || f.title,
        content: result.content || f.content,
        note:    result.note    || f.note,
      }));
      showToast("投稿を丸ごと生成しました ✨");
    } catch { showToast("生成に失敗しました"); }
    setAiFullLoading(false);
    setAiStep("");
  };

  // Suno×TikTok素材を生成し、投稿に保存
  const handleSuno = async () => {
    if (!selected) return;
    setSunoLoading(true);
    try {
      const result = await generateSunoTikTok(selected);
      if (!result) { showToast("生成結果の解析に失敗しました"); setSunoLoading(false); return; }
      const now = new Date().toISOString();
      const updated = { ...selected, suno: { ...result, generatedAt: now }, updatedAt: now };
      setSelected(updated);
      setPosts(ps => ps.map(p => p.id === updated.id ? updated : p));
      showToast("Suno×TikTok素材を生成しました 🎵");
    } catch { showToast("生成に失敗しました"); }
    setSunoLoading(false);
  };

  // 今すぐ投稿(選択中プラットフォームへ即時投稿)
  const handlePublish = async () => {
    if (!selected) return;
    const targets = (selected.platforms || []).filter(p => AUTO_PUBLISH_PLATFORMS.includes(p));
    if (targets.length === 0) { showToast("自動投稿に対応したプラットフォームが選択されていません"); return; }
    if (!window.confirm(`${targets.map(p => pfOf(p)?.label).join("・")} へ今すぐ投稿しますか？`)) return;
    setPublishLoading(true);
    try {
      const { post: updated } = await publishNow(selected.id);
      setSelected(updated);
      setPosts(ps => ps.map(p => p.id === updated.id ? updated : p));
      const okCount = Object.values(updated.publishResults || {}).filter(r => r.status === "success").length;
      showToast(okCount > 0 ? `投稿しました 🚀 (${okCount}件成功)` : "投稿に失敗しました。下の結果を確認してください");
    } catch (e) { showToast(e.message || "投稿に失敗しました"); }
    setPublishLoading(false);
  };

  // ファイルアップロード(画像/動画) → メディアURL欄へ追記
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setMediaUploading(true);
    try {
      const urls = [];
      for (const f of files) {
        const { url } = await uploadMedia(f, f.name);
        urls.push(url);
      }
      setForm(fm => ({ ...fm, mediaUrls: [...(fm.mediaUrls || []).filter(Boolean), ...urls] }));
      showToast(`${urls.length}件アップロードしました 📁`);
    } catch (err) { showToast(err.message || "アップロードに失敗しました"); }
    setMediaUploading(false);
  };

  // 本文からカルーセルのスライド構成を生成し、Canvasでプレビュー画像化
  const handleCarousel = async () => {
    if (!form.content.trim()) { showToast("先に本文を入力(または生成)してください"); return; }
    setCarouselLoading(true);
    try {
      const { slides } = await generateCarousel(form);
      if (!slides?.length) { showToast("生成結果が空でした"); setCarouselLoading(false); return; }
      setCarouselSlides(slides);
      setCarouselPreviews(slides.map((s, i) => renderSlide(s, i, slides.length).toDataURL("image/png")));
      showToast(`スライド${slides.length}枚の構成を生成しました 🖼`);
    } catch (err) { showToast(err.message || "生成に失敗しました"); }
    setCarouselLoading(false);
  };

  // プレビュー中のスライドを画像としてアップロードし、メディアURL欄へ追記
  const handleAddCarousel = async () => {
    if (carouselSlides.length === 0) return;
    setMediaUploading(true);
    try {
      const urls = [];
      for (let i = 0; i < carouselSlides.length; i++) {
        const canvas = renderSlide(carouselSlides[i], i, carouselSlides.length);
        const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
        const { url } = await uploadMedia(blob, `slide-${i + 1}.png`);
        urls.push(url);
      }
      setForm(fm => ({ ...fm, mediaUrls: [...(fm.mediaUrls || []).filter(Boolean), ...urls] }));
      clearCarousel();
      showToast(`スライド${urls.length}枚をメディアに追加しました ✅`);
    } catch (err) { showToast(err.message || "アップロードに失敗しました"); }
    setMediaUploading(false);
  };

  // クリップボードコピー
  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch { showToast("コピーに失敗しました"); }
  };

  const auOf  = (id) => AUDIENCE_TIERS.find(a => a.id === id);
  const ptOf  = (id) => POST_TYPES.find(p => p.id === id);
  const plOf  = (id) => CONTENT_PILLARS.find(p => p.id === id);
  const pfOf  = (id) => PLATFORMS.find(p => p.id === id);

  // ストレージリセット
  const resetStorage = () => {
    if (!window.confirm("すべての投稿データをリセットしますか？この操作は取り消せません。")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      setPosts(INITIAL_POSTS);
      showToast("データをリセットしました");
    } catch { showToast("リセットに失敗しました"); }
  };

  // ══════════════════════════════════════════════
  // レンダー
  // ══════════════════════════════════════════════

  // サーバからのロード中
  if (!ready) {
    return (
      <div style={{ minHeight:"100vh", background:"radial-gradient(ellipse at 20% 0%,#1a0533 0%,#0d0d1a 55%,#0a1628 100%)", display:"flex", alignItems:"center", justifyContent:"center", flexDirection:"column", gap:16, fontFamily:"'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" }}>
        <span style={{ fontSize:40 }}>🔮</span>
        <div style={{ fontSize:14, color:"#c4b5fd", fontWeight:700 }}>データを読み込んでいます…</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(ellipse at 20% 0%,#1a0533 0%,#0d0d1a 55%,#0a1628 100%)", fontFamily: "'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif", color: "#ede9fe" }}>

      {/* HEADER */}
      <header style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"14px 20px", background:"rgba(255,255,255,0.03)", backdropFilter:"blur(20px)", borderBottom:"1px solid rgba(192,168,255,0.1)", position:"sticky", top:0, zIndex:100 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ fontSize:24 }}>🔮</span>
          <div>
            <div style={{ fontWeight:800, fontSize:15, color:"#c4b5fd", letterSpacing:"0.04em" }}>Creator SNS Studio</div>
            <div style={{ fontSize:10, color:"#5b4f80", letterSpacing:"0.1em" }}>DIVINATION × COUNSELING</div>
          </div>
        </div>
        <div style={{ display:"flex", gap:6, alignItems:"center" }}>
          {/* 蓄積件数バッジ */}
          <div style={{ background:"rgba(139,92,246,0.15)", border:"1px solid rgba(139,92,246,0.3)", borderRadius:8, padding:"5px 10px", fontSize:11, color:"#a78bfa", fontWeight:700, display:"flex", alignItems:"center", gap:5 }}>
            <span>💾</span>
            <span>{posts.length}件蓄積</span>
          </div>
          {["matrix","strategy","posts"].map(t => (
            <button key={t} onClick={() => { setActiveTab(t); setView("list"); }} style={tabBtn(activeTab === t)}>
              {{ matrix:"分類マトリクス", strategy:"戦略マップ", posts:"投稿管理" }[t]}
            </button>
          ))}
          {activeTab === "posts" && view !== "form" && (
            <button onClick={openNew} style={{ background:"linear-gradient(135deg,#6d28d9,#a855f7)", border:"none", borderRadius:9, color:"#fff", padding:"8px 16px", fontWeight:700, fontSize:13, cursor:"pointer", boxShadow:"0 4px 14px rgba(139,92,246,0.35)" }}>＋ 新規</button>
          )}
          <button onClick={resetStorage} title="データをリセット" style={{ background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.25)", borderRadius:8, color:"#f87171", padding:"6px 10px", fontSize:12, cursor:"pointer", fontWeight:700 }}>🗑</button>
        </div>
      </header>

      {toast && (
        <div style={{ position:"fixed", top:72, left:"50%", transform:"translateX(-50%)", background:"rgba(109,40,217,0.95)", backdropFilter:"blur(12px)", borderRadius:10, padding:"10px 22px", fontSize:13, fontWeight:700, zIndex:999, boxShadow:"0 8px 32px rgba(0,0,0,0.5)" }}>{toast}</div>
      )}

      <div style={{ maxWidth:820, margin:"0 auto", padding:"22px 14px" }}>

        {/* ══ 分類マトリクス ══ */}
        {activeTab === "matrix" && (
          <div>
            <h2 style={{ fontSize:16, fontWeight:800, color:"#c4b5fd", marginBottom:6 }}>📊 ターゲット × 投稿種別 分類マトリクス</h2>
            <p style={{ fontSize:12, color:"#5b4f80", marginBottom:20 }}>◎ 最適 / ○ 有効 / △ 限定的 / × 非推奨</p>

            {/* マトリクス表 */}
            <div style={{ overflowX:"auto", marginBottom:28 }}>
              <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
                <thead>
                  <tr>
                    <th style={{ padding:"10px 14px", textAlign:"left", color:"#5b4f80", fontSize:11, fontWeight:700, borderBottom:"1px solid rgba(255,255,255,0.07)", whiteSpace:"nowrap" }}>ターゲット</th>
                    {POST_TYPES.map(pt => (
                      <th key={pt.id} style={{ padding:"10px 10px", textAlign:"center", color:pt.color, fontSize:11, fontWeight:700, borderBottom:"1px solid rgba(255,255,255,0.07)", whiteSpace:"nowrap" }}>
                        {pt.icon}<br/>{pt.label}
                      </th>
                    ))}
                    <th style={{ padding:"10px 10px", textAlign:"center", color:"#5b4f80", fontSize:11, fontWeight:700, borderBottom:"1px solid rgba(255,255,255,0.07)" }}>投稿数</th>
                  </tr>
                </thead>
                <tbody>
                  {AUDIENCE_TIERS.map((au, i) => (
                    <tr key={au.id} style={{ background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
                      <td style={{ padding:"12px 14px", borderBottom:"1px solid rgba(255,255,255,0.04)" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                          <span style={{ width:8, height:8, borderRadius:"50%", background:au.color, display:"inline-block", flexShrink:0 }} />
                          <div>
                            <div style={{ fontWeight:700, fontSize:13, color:"#ede9fe" }}>{au.label}</div>
                            <div style={{ fontSize:10, color:"#5b4f80" }}>{au.ageNote}</div>
                          </div>
                        </div>
                      </td>
                      {POST_TYPES.map(pt => {
                        const rec = RECOMMENDATION_MATRIX[au.id][pt.id];
                        return (
                          <td key={pt.id} style={{ padding:"12px 10px", textAlign:"center", borderBottom:"1px solid rgba(255,255,255,0.04)" }}>
                            <span style={{ fontSize:16, fontWeight:800, color:REC_COLOR[rec] }}>{rec}</span>
                          </td>
                        );
                      })}
                      <td style={{ padding:"12px 10px", textAlign:"center", borderBottom:"1px solid rgba(255,255,255,0.04)" }}>
                        <span style={{ background:au.color+"22", color:au.color, border:`1px solid ${au.color}44`, borderRadius:6, padding:"2px 10px", fontSize:12, fontWeight:700 }}>
                          {stats.byAudience[au.id]}件
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 投稿種別ごとの説明カード */}
            <div style={{ fontSize:11, color:"#5b4f80", fontWeight:700, letterSpacing:"0.1em", marginBottom:12 }}>POST TYPES — 投稿種別ガイド</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:24 }}>
              {POST_TYPES.map(pt => (
                <div key={pt.id} style={{ background:pt.color+"0f", border:`1px solid ${pt.color}2a`, borderRadius:14, padding:"14px 16px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                    <span style={{ fontSize:18 }}>{pt.icon}</span>
                    <span style={{ fontWeight:800, fontSize:13, color:pt.color }}>{pt.label}</span>
                    <span style={{ fontSize:11, color:"#5b4f80" }}>{pt.desc}</span>
                  </div>
                  <div style={{ fontSize:11, color:"#6b5fa0", lineHeight:1.6 }}>
                    {{
                      awareness:  "「これは私のことだ」と感じさせる共感コンテンツ。占い・感情ワードで入口を作る。",
                      trust:      "専門知識・心理用語を1つ使い、信頼と深みを示す。実績・事例も有効。",
                      cta:        "カウンセリング・LINE登録・DM誘導など明確な行動を促す。富裕層は紹介制を前面に。",
                      branding:   "世界観・日常・想いを発信。親近感と品格を同時に演出する。",
                      seasonal:   "満月・節気・年度節目など旬のキーワードと内面テーマを結びつける。",
                    }[pt.id]}
                  </div>
                  <div style={{ marginTop:8, fontSize:11, color:"#4a3f70" }}>
                    投稿数: <strong style={{ color:pt.color }}>{stats.byType[pt.id]}件</strong>
                  </div>
                </div>
              ))}
            </div>

            {/* ターゲット別おすすめ投稿タイプ */}
            <div style={{ fontSize:11, color:"#5b4f80", fontWeight:700, letterSpacing:"0.1em", marginBottom:12 }}>TARGET GUIDE — ターゲット別おすすめ発信戦術</div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:12 }}>
              {AUDIENCE_TIERS.map(au => (
                <button key={au.id} onClick={() => setMatrixAudience(au.id)} style={{ background: matrixAudience===au.id ? au.color+"22" : "rgba(255,255,255,0.04)", border:`1px solid ${matrixAudience===au.id ? au.color : "rgba(255,255,255,0.08)"}`, borderRadius:8, color: matrixAudience===au.id ? au.color : "#5b4f80", padding:"6px 14px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                  {au.label}
                </button>
              ))}
            </div>
            {(() => {
              const au = auOf(matrixAudience);
              const recs = RECOMMENDATION_MATRIX[matrixAudience];
              return (
                <div style={{ background:"rgba(255,255,255,0.03)", border:`1px solid ${au.color}33`, borderRadius:14, padding:"16px 18px" }}>
                  <div style={{ fontWeight:800, color:au.color, marginBottom:4, fontSize:14 }}>{au.label} への発信戦術</div>
                  <div style={{ fontSize:12, color:"#6b5fa0", marginBottom:12 }}>{au.desc}　|　{au.ageNote}</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                    {POST_TYPES.sort((a,b) => {
                      const order = {"◎":0,"○":1,"△":2,"×":3};
                      return order[recs[a.id]] - order[recs[b.id]];
                    }).map(pt => (
                      <div key={pt.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <span style={{ fontSize:14, fontWeight:800, color:REC_COLOR[recs[pt.id]], width:20, textAlign:"center" }}>{recs[pt.id]}</span>
                        <span style={{ fontSize:13 }}>{pt.icon}</span>
                        <span style={{ fontSize:13, color:"#c4b5fd", fontWeight:700 }}>{pt.label}</span>
                        <span style={{ fontSize:11, color:"#5b4f80" }}>— {pt.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ══ 戦略マップ ══ */}
        {activeTab === "strategy" && (
          <div>
            <h2 style={{ fontSize:16, fontWeight:800, color:"#c4b5fd", marginBottom:20 }}>📊 発信戦略マップ</h2>

            <div style={{ fontSize:11, color:"#5b4f80", fontWeight:700, letterSpacing:"0.1em", marginBottom:10 }}>FUNNEL — 認知 → 信頼 → カウンセリング誘導</div>
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:26 }}>
              {[
                { icon:"🌊", label:"認知", desc:"共感・気づき・季節・ブランディング", types:["awareness","branding","seasonal"], plat:["instagram","tiktok","threads"] },
                { icon:"🤝", label:"信頼", desc:"専門知識・実績・心理コンテンツ",   types:["trust"],                         plat:["instagram","facebook","threads"] },
                { icon:"🚪", label:"誘導", desc:"CTA・LINE誘導・紹介制申し込み",    types:["cta"],                           plat:["line","facebook"] },
              ].map((row, i) => (
                <div key={i} style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(192,168,255,0.1)", borderRadius:12, padding:"14px 18px", display:"flex", alignItems:"center", gap:14, width:`${100-i*10}%` }}>
                  <span style={{ fontSize:20 }}>{row.icon}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:13, color:"#e9d5ff", marginBottom:2 }}>{row.label}</div>
                    <div style={{ fontSize:11, color:"#5b4f80" }}>{row.desc}</div>
                  </div>
                  <div style={{ display:"flex", gap:4 }}>
                    {row.plat.map(pid => {
                      const p = pfOf(pid);
                      return p ? <span key={pid} style={{ background:p.color+"22", color:p.color, border:`1px solid ${p.color}44`, borderRadius:6, padding:"2px 7px", fontSize:11, fontWeight:600 }}>{p.emoji}</span> : null;
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize:11, color:"#5b4f80", fontWeight:700, letterSpacing:"0.1em", marginBottom:10 }}>CONTENT PILLARS — 3本柱</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginBottom:26 }}>
              {CONTENT_PILLARS.map(p => (
                <div key={p.id} style={{ background:p.color+"0f", border:`1px solid ${p.color}2a`, borderRadius:14, padding:"14px", textAlign:"center" }}>
                  <div style={{ fontSize:18, marginBottom:4 }}>{p.label.split(" ")[0]}</div>
                  <div style={{ fontSize:12, fontWeight:700, color:p.color, marginBottom:3 }}>{p.label.split(" ").slice(1).join(" ")}</div>
                  <div style={{ fontSize:11, color:"#5b4f80" }}>{p.desc}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize:11, color:"#5b4f80", fontWeight:700, letterSpacing:"0.1em", marginBottom:10 }}>TARGET TIERS — 5層構造</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:20 }}>
              {AUDIENCE_TIERS.map(au => (
                <div key={au.id} style={{ background:au.color+"0d", border:`1px solid ${au.color}2a`, borderRadius:14, padding:"14px 16px" }}>
                  <div style={{ fontWeight:800, color:au.color, marginBottom:2, fontSize:13 }}>{au.label}</div>
                  <div style={{ fontSize:11, color:"#6b5fa0", marginBottom:6 }}>{au.desc}</div>
                  <div style={{ fontSize:10, color:"#4a3f70", fontStyle:"italic" }}>{au.ageNote}</div>
                </div>
              ))}
            </div>

            <div style={{ background:"rgba(251,191,36,0.07)", border:"1px solid rgba(251,191,36,0.22)", borderRadius:12, padding:"13px 16px", fontSize:12, color:"#fcd34d", lineHeight:1.7 }}>
              ⚠️ <strong>配慮事項</strong>：小中学生・高校生向けは特に「追い詰めない」「選択肢を示す」を優先。CTAは成人層・富裕層向けに限定することを推奨します。
            </div>
          </div>
        )}

        {/* ══ 投稿管理 LIST ══ */}
        {activeTab === "posts" && view === "list" && (
          <>
            {/* ステータスサマリー */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8, marginBottom:18 }}>
              {["下書き","予定","投稿済み"].map(s => {
                const cnt = posts.filter(p => p.status === s).length;
                const m = STATUS_META[s];
                return (
                  <button key={s} onClick={() => setFilters(f => ({ ...f, status: f.status===s ? "すべて" : s }))}
                    style={{ background: filters.status===s ? m.bg : "rgba(255,255,255,0.03)", border:`1px solid ${filters.status===s ? m.color+"66" : "rgba(255,255,255,0.07)"}`, borderRadius:12, padding:"12px 8px", cursor:"pointer", textAlign:"center" }}>
                    <div style={{ fontSize:20, fontWeight:800, color:m.color }}>{cnt}</div>
                    <div style={{ fontSize:11, color:"#5b4f80", marginTop:2 }}>{s}</div>
                  </button>
                );
              })}
            </div>

            {/* フィルター */}
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:18 }}>
              {/* ターゲット層フィルター */}
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
                <span style={{ fontSize:10, color:"#5b4f80", fontWeight:700, whiteSpace:"nowrap" }}>層：</span>
                <FChip active={filters.audience==="すべて"} color="#a78bfa" onClick={() => setFilters(f=>({...f,audience:"すべて"}))}>すべて</FChip>
                {AUDIENCE_TIERS.map(au => (
                  <FChip key={au.id} active={filters.audience===au.id} color={au.color} onClick={() => setFilters(f=>({...f,audience:au.id}))}>{au.label}</FChip>
                ))}
              </div>
              {/* 投稿種別フィルター */}
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
                <span style={{ fontSize:10, color:"#5b4f80", fontWeight:700, whiteSpace:"nowrap" }}>種別：</span>
                <FChip active={filters.postType==="すべて"} color="#818cf8" onClick={() => setFilters(f=>({...f,postType:"すべて"}))}>すべて</FChip>
                {POST_TYPES.map(pt => (
                  <FChip key={pt.id} active={filters.postType===pt.id} color={pt.color} onClick={() => setFilters(f=>({...f,postType:pt.id}))}>{pt.icon}{pt.label}</FChip>
                ))}
              </div>
              {/* コンテンツ軸フィルター */}
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
                <span style={{ fontSize:10, color:"#5b4f80", fontWeight:700, whiteSpace:"nowrap" }}>軸：</span>
                <FChip active={filters.pillar==="すべて"} color="#c084fc" onClick={() => setFilters(f=>({...f,pillar:"すべて"}))}>すべて</FChip>
                {CONTENT_PILLARS.map(pl => (
                  <FChip key={pl.id} active={filters.pillar===pl.id} color={pl.color} onClick={() => setFilters(f=>({...f,pillar:pl.id}))}>{pl.label}</FChip>
                ))}
              </div>
            </div>

            <div style={{ fontSize:11, color:"#4a3f70", marginBottom:12 }}>{filtered.length}件表示</div>

            {filtered.length === 0 ? (
              <div style={{ textAlign:"center", color:"#3a2f60", padding:"60px 0", fontSize:14 }}>投稿がありません 🌙</div>
            ) : filtered.map(post => {
              const au = auOf(post.audience);
              const pt = ptOf(post.postType);
              const pl = plOf(post.pillar);
              const sm = STATUS_META[post.status];
              return (
                <div key={post.id}
                  onClick={() => openDetail(post)}
                  onMouseEnter={e => e.currentTarget.style.borderColor="rgba(192,168,255,0.35)"}
                  onMouseLeave={e => e.currentTarget.style.borderColor="rgba(192,168,255,0.1)"}
                  style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(192,168,255,0.1)", borderRadius:16, padding:"16px 18px", marginBottom:10, cursor:"pointer", transition:"border-color 0.2s" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
                    <div style={{ fontWeight:700, fontSize:14, color:"#ede9fe", flex:1, marginRight:10 }}>{post.title}</div>
                    <span style={{ background:sm.bg, color:sm.color, border:`1px solid ${sm.color}44`, borderRadius:6, padding:"2px 9px", fontSize:11, fontWeight:700, whiteSpace:"nowrap" }}>{post.status}</span>
                  </div>
                  <div style={{ fontSize:12, color:"#6b5fa0", lineHeight:1.5, marginBottom:10, display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}>{post.content}</div>
                  <div style={{ display:"flex", gap:6, flexWrap:"wrap", alignItems:"center" }}>
                    {au && <Tag color={au.color}>{au.label}</Tag>}
                    {pt && <Tag color={pt.color}>{pt.icon}{pt.label}</Tag>}
                    {pl && <Tag color={pl.color}>{pl.label}</Tag>}
                    {post.platforms.map(pid => { const p=pfOf(pid); return p ? <Tag key={pid} color={p.color}>{p.emoji}</Tag> : null; })}
                    {post.suno && <Tag color="#69C9D0">🎵 素材あり</Tag>}
                    <span style={{ fontSize:10, color:"#3a2f60", marginLeft:"auto", display:"flex", flexDirection:"column", alignItems:"flex-end", gap:1 }}>
                      {post.scheduledAt && <span>📅 {post.scheduledAt.replace("T", " ")}</span>}
                      {post.createdAt && <span>🕐 {new Date(post.createdAt).toLocaleDateString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</span>}
                    </span>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* ══ 詳細 ══ */}
        {activeTab === "posts" && view === "detail" && selected && (() => {
          const au=auOf(selected.audience), pt=ptOf(selected.postType), pl=plOf(selected.pillar), sm=STATUS_META[selected.status];
          const suno = selected.suno;
          return (
            <div>
              <button onClick={() => setView("list")} style={backBtnSt}>← 一覧に戻る</button>
              <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(192,168,255,0.12)", borderRadius:18, padding:"22px 20px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                  <h2 style={{ margin:0, fontSize:17, color:"#ede9fe", fontWeight:800, flex:1, marginRight:12 }}>{selected.title}</h2>
                  <span style={{ background:sm.bg, color:sm.color, border:`1px solid ${sm.color}55`, borderRadius:8, padding:"4px 12px", fontSize:12, fontWeight:700 }}>{selected.status}</span>
                </div>
                <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:12 }}>
                  {au && <Tag color={au.color}>{au.label}</Tag>}
                  {pt && <Tag color={pt.color}>{pt.icon} {pt.label}</Tag>}
                  {pl && <Tag color={pl.color}>{pl.label}</Tag>}
                  {selected.platforms.map(pid => { const p=pfOf(pid); return p ? <Tag key={pid} color={p.color}>{p.emoji} {p.label}</Tag> : null; })}
                </div>
                <div style={{ display:"flex", gap:16, flexWrap:"wrap", fontSize:12, color:"#5b4f80", marginBottom:12 }}>
                  {selected.scheduledAt && <span>📅 投稿予定：{selected.scheduledAt.replace("T", " ")}</span>}
                  {selected.createdAt   && <span>🕐 作成：{new Date(selected.createdAt).toLocaleString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</span>}
                  {selected.updatedAt   && <span>✏️ 更新：{new Date(selected.updatedAt).toLocaleString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</span>}
                </div>
                <div style={{ background:"rgba(0,0,0,0.25)", borderRadius:12, padding:16, fontSize:14, lineHeight:1.85, color:"#ede9fe", whiteSpace:"pre-wrap", marginBottom:12 }}>{selected.content}</div>
                {selected.note && <div style={{ fontSize:12, color:"#5b4f80", fontStyle:"italic", marginBottom:18 }}>📝 {selected.note}</div>}

                {/* ── Suno × TikTok 素材パネル ── */}
                <div style={{ background:"rgba(105,201,208,0.06)", border:"1px solid rgba(105,201,208,0.25)", borderRadius:14, padding:"16px", marginBottom:18 }}>
                  <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
                    <div>
                      <div style={{ fontSize:13, fontWeight:800, color:"#69C9D0" }}>🎵 Suno × TikTok 素材</div>
                      <div style={{ fontSize:11, color:"#5b4f80", marginTop:2 }}>この投稿からSuno用プロンプトとTikTokキャプションを生成し、コピーして貼り付け</div>
                    </div>
                  </div>
                  <button onClick={handleSuno} disabled={sunoLoading} style={{ width:"100%", background: sunoLoading ? "rgba(105,201,208,0.15)" : "linear-gradient(135deg,#0e7490,#69C9D0)", border:"none", borderRadius:10, color:"#fff", padding:"11px", fontWeight:800, fontSize:13, cursor: sunoLoading ? "not-allowed" : "pointer", marginBottom: suno ? 14 : 0 }}>
                    {sunoLoading ? "✨ 生成中…" : suno ? "🔄 素材を再生成" : "🚀 Suno×TikTok素材を生成"}
                  </button>

                  {suno && (
                    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                      <CopyCard k="songTitle" label="🏷️ Suno｜曲タイトル" text={suno.songTitle} copiedKey={copiedKey} onCopy={copyText} hint="Sunoの「Song Title」欄に貼り付け" />
                      <CopyCard k="sunoStyle" label="🎼 Suno｜Style of Music（英語プロンプト）" text={suno.sunoStyle} copiedKey={copiedKey} onCopy={copyText} hint="Sunoの「Style of Music」欄に貼り付け" />
                      <CopyCard k="sunoLyrics" label="🎤 Suno｜歌詞" text={suno.sunoLyrics} copiedKey={copiedKey} onCopy={copyText} hint="Sunoの「Lyrics」欄に貼り付け（Customモード）" />
                      {typeof suno.styleInfluence === "number" && (
                        <SliderCard label="🎚️ スタイルの影響" value={suno.styleInfluence} zones={STYLE_INFLUENCE_ZONES} reason={suno.styleInfluenceReason} />
                      )}
                      {typeof suno.weirdness === "number" && (
                        <SliderCard label="🌀 奇抜さ" value={suno.weirdness} zones={WEIRDNESS_ZONES} reason={suno.weirdnessReason} />
                      )}
                      <CopyCard k="tiktokCaption" label="📱 TikTok｜キャプション" text={suno.tiktokCaption} copiedKey={copiedKey} onCopy={copyText} />
                      <CopyCard k="hashtags" label="#️⃣ TikTok｜ハッシュタグ" text={(suno.hashtags||[]).join(" ")} copiedKey={copiedKey} onCopy={copyText} />
                      {suno.videoIdea && (
                        <div style={{ fontSize:11, color:"#67e8f9", background:"rgba(103,232,249,0.06)", border:"1px solid rgba(103,232,249,0.18)", borderRadius:10, padding:"10px 12px", lineHeight:1.7 }}>
                          🎬 <strong>動画構成案</strong>：{suno.videoIdea}
                        </div>
                      )}
                      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                        <button onClick={() => copyText("all", `【曲タイトル】\n${suno.songTitle || ""}\n\n【Sunoスタイル】\n${suno.sunoStyle}\n\n【Suno歌詞】\n${suno.sunoLyrics}\n\n【スタイルの影響】${suno.styleInfluence ?? "-"} / 100（${zoneOf(suno.styleInfluence, STYLE_INFLUENCE_ZONES)}）\n【奇抜さ】${suno.weirdness ?? "-"} / 100（${zoneOf(suno.weirdness, WEIRDNESS_ZONES)}）\n\n【TikTokキャプション】\n${suno.tiktokCaption}\n\n${(suno.hashtags||[]).join(" ")}`)}
                          style={{ background:"rgba(105,201,208,0.12)", border:"1px solid rgba(105,201,208,0.3)", borderRadius:9, color:"#69C9D0", padding:"9px", fontWeight:700, fontSize:12, cursor:"pointer" }}>
                          {copiedKey === "all" ? "✅ コピーしました" : "📋 すべてまとめてコピー"}
                        </button>
                        <button onClick={() => copyText("json", JSON.stringify({ songTitle: suno.songTitle, sunoStyle: suno.sunoStyle, sunoLyrics: suno.sunoLyrics, styleInfluence: suno.styleInfluence, weirdness: suno.weirdness, tiktokCaption: suno.tiktokCaption, hashtags: suno.hashtags, videoIdea: suno.videoIdea }, null, 2))}
                          style={{ background:"rgba(167,139,250,0.12)", border:"1px solid rgba(167,139,250,0.3)", borderRadius:9, color:"#c4b5fd", padding:"9px", fontWeight:700, fontSize:12, cursor:"pointer" }}>
                          {copiedKey === "json" ? "✅ コピーしました" : "🎬 動画素材JSONをコピー"}
                        </button>
                      </div>
                      <div style={{ fontSize:10, color:"#4a3f70", lineHeight:1.6 }}>💡 「🎬 動画素材JSON」はClaude Codeの動画生成プロジェクトで <code style={{ color:"#8b7fc0" }}>material.json</code> として保存して使います</div>
                      {suno.generatedAt && <div style={{ fontSize:10, color:"#3a2f60", textAlign:"right" }}>生成: {new Date(suno.generatedAt).toLocaleString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</div>}
                    </div>
                  )}
                </div>

                {/* ── 自動投稿パネル ── */}
                <div style={{ background:"rgba(225,48,108,0.05)", border:"1px solid rgba(225,48,108,0.25)", borderRadius:14, padding:"16px", marginBottom:18 }}>
                  <div style={{ fontSize:13, fontWeight:800, color:"#f472b6", marginBottom:2 }}>🚀 自動投稿</div>
                  <div style={{ fontSize:11, color:"#5b4f80", marginBottom:10 }}>
                    ステータス「予定」+ 投稿予定日時で自動投稿されます。メディア: {(selected.mediaUrls||[]).filter(Boolean).length}件
                  </div>
                  {(selected.mediaUrls||[]).filter(Boolean).length > 0 && (
                    <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:4, marginBottom:10 }}>
                      {(selected.mediaUrls||[]).filter(Boolean).map((u, i) => (
                        /\.(mp4|mov|m4v)(\?|$)/i.test(u)
                          ? <div key={i} style={{ width:64, height:80, borderRadius:8, background:"rgba(0,0,0,0.3)", border:"1px solid rgba(192,168,255,0.2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, flexShrink:0 }}>🎞</div>
                          : <img key={i} src={u} alt={`media ${i+1}`} style={{ width:64, height:80, objectFit:"cover", borderRadius:8, border:"1px solid rgba(192,168,255,0.2)", flexShrink:0 }} onError={e => { e.currentTarget.style.opacity = 0.25; }} />
                      ))}
                    </div>
                  )}
                  <div style={{ display:"flex", flexDirection:"column", gap:6, marginBottom:10 }}>
                    {(selected.platforms||[]).map(pid => {
                      const p = pfOf(pid);
                      const r = selected.publishResults?.[pid];
                      const supported = AUTO_PUBLISH_PLATFORMS.includes(pid);
                      return (
                        <div key={pid} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12 }}>
                          <span style={{ color:p?.color, fontWeight:700, minWidth:96 }}>{p?.emoji} {p?.label}</span>
                          {!supported ? (
                            <span style={{ color:"#4a3f70" }}>手動投稿(自動投稿は今後対応)</span>
                          ) : r?.status === "success" ? (
                            <span style={{ color:"#4ade80" }}>✅ 投稿済み {r.at && `(${new Date(r.at).toLocaleString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })})`}</span>
                          ) : r?.status === "error" ? (
                            <span style={{ color:"#f87171" }}>⚠️ {r.error}</span>
                          ) : (
                            <span style={{ color:"#5b4f80" }}>未投稿</span>
                          )}
                        </div>
                      );
                    })}
                    {(selected.platforms||[]).length === 0 && (
                      <div style={{ fontSize:12, color:"#4a3f70" }}>配信プラットフォームが未選択です</div>
                    )}
                  </div>
                  <button onClick={handlePublish} disabled={publishLoading} style={{ width:"100%", background: publishLoading ? "rgba(225,48,108,0.15)" : "linear-gradient(135deg,#be185d,#E1306C)", border:"none", borderRadius:10, color:"#fff", padding:"11px", fontWeight:800, fontSize:13, cursor: publishLoading ? "not-allowed" : "pointer" }}>
                    {publishLoading ? "🚀 投稿中…" : "🚀 今すぐ投稿"}
                  </button>
                </div>

                <div style={{ display:"flex", gap:10 }}>
                  <button onClick={() => openEdit(selected)} style={{ flex:1, background:"linear-gradient(135deg,#5b21b6,#7c3aed)", border:"none", borderRadius:10, color:"#fff", padding:"12px", fontWeight:700, fontSize:14, cursor:"pointer" }}>✏️ 編集</button>
                  <button onClick={() => del(selected.id)} style={{ background:"rgba(239,68,68,0.12)", border:"1px solid rgba(239,68,68,0.3)", borderRadius:10, color:"#f87171", padding:"12px 20px", fontWeight:700, fontSize:14, cursor:"pointer" }}>削除</button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ══ フォーム ══ */}
        {activeTab === "posts" && view === "form" && (
          <div>
            <button onClick={() => setView("list")} style={backBtnSt}>← 一覧に戻る</button>
            <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(192,168,255,0.12)", borderRadius:18, padding:"22px 20px" }}>
              <h2 style={{ margin:"0 0 20px", fontSize:16, fontWeight:800, color:"#ede9fe" }}>
                {isEditing ? "✏️ 投稿を編集" : "✨ 新規投稿"}
              </h2>

              {/* ── STEP 1: ターゲット層 ── */}
              <FormLabel>① 🎯 ターゲット層を選ぶ</FormLabel>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:10 }}>
                {AUDIENCE_TIERS.map(au => (
                  <button key={au.id} onClick={() => setForm(f=>({...f,audience:au.id}))} style={{ background: form.audience===au.id ? au.color+"28" : "rgba(255,255,255,0.04)", border:`1px solid ${form.audience===au.id ? au.color : "rgba(255,255,255,0.08)"}`, borderRadius:8, color: form.audience===au.id ? au.color : "#5b4f80", padding:"7px 13px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                    {au.label}
                  </button>
                ))}
              </div>
              {form.audience && (() => {
                const au = auOf(form.audience);
                const recs = RECOMMENDATION_MATRIX[form.audience];
                return (
                  <div style={{ background:au.color+"0d", border:`1px solid ${au.color}2a`, borderRadius:10, padding:"10px 14px", marginBottom:14, fontSize:11 }}>
                    <span style={{ color:au.color, fontWeight:700 }}>{au.label}</span>
                    <span style={{ color:"#5b4f80", marginLeft:8 }}>{au.ageNote}</span>
                    <span style={{ color:"#3a2f60", marginLeft:8 }}>おすすめ：{POST_TYPES.filter(pt => recs[pt.id]==="◎").map(pt => `${pt.icon}${pt.label}`).join(" / ")}</span>
                  </div>
                );
              })()}

              {/* ── STEP 2: 投稿種別 ── */}
              <FormLabel>② 📌 投稿種別を選ぶ</FormLabel>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
                {POST_TYPES.map(pt => {
                  const rec = form.audience ? RECOMMENDATION_MATRIX[form.audience][pt.id] : "";
                  return (
                    <button key={pt.id} onClick={() => setForm(f=>({...f,postType:pt.id}))}
                      style={{ background: form.postType===pt.id ? pt.color+"28" : "rgba(255,255,255,0.04)", border:`1px solid ${form.postType===pt.id ? pt.color : "rgba(255,255,255,0.08)"}`, borderRadius:8, color: form.postType===pt.id ? pt.color : "#5b4f80", padding:"7px 13px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                      {pt.icon}{pt.label}
                      {rec && <span style={{ fontSize:9, color:REC_COLOR[rec], marginLeft:4 }}>{rec}</span>}
                    </button>
                  );
                })}
              </div>

              {/* ── STEP 3: コンテンツ軸 ── */}
              <FormLabel>③ ✨ コンテンツ軸を選ぶ</FormLabel>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
                {CONTENT_PILLARS.map(pl => (
                  <button key={pl.id} onClick={() => setForm(f=>({...f,pillar:pl.id}))} style={{ background: form.pillar===pl.id ? pl.color+"28" : "rgba(255,255,255,0.04)", border:`1px solid ${form.pillar===pl.id ? pl.color : "rgba(255,255,255,0.08)"}`, borderRadius:8, color: form.pillar===pl.id ? pl.color : "#5b4f80", padding:"7px 13px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                    {pl.label}
                  </button>
                ))}
              </div>

              {/* ── STEP 4: プラットフォーム ── */}
              <FormLabel>④ 📱 配信プラットフォーム</FormLabel>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:20 }}>
                {PLATFORMS.map(p => (
                  <button key={p.id} onClick={() => togglePlatform(p.id)} style={{ background: form.platforms.includes(p.id) ? p.color+"28" : "rgba(255,255,255,0.04)", border:`1px solid ${form.platforms.includes(p.id) ? p.color : "rgba(255,255,255,0.08)"}`, borderRadius:8, color: form.platforms.includes(p.id) ? p.color : "#5b4f80", padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer" }}>
                    {p.emoji} {p.label}{p.tier==="premium" ? " 👑" : ""}
                  </button>
                ))}
              </div>

              {/* ── STEP 5: AI全自動生成 ── */}
              <div style={{ background:"rgba(109,40,217,0.12)", border:"1px solid rgba(167,139,250,0.3)", borderRadius:14, padding:"16px", marginBottom:18 }}>
                <div style={{ fontSize:12, fontWeight:800, color:"#c4b5fd", marginBottom:4 }}>⑤ 🤖 タイトル・本文・メモを全自動生成</div>
                <div style={{ fontSize:11, color:"#5b4f80", marginBottom:12 }}>上の①〜④の設定だけでタイトルから丸ごとAIが作成します</div>
                <button onClick={handleFullAI} disabled={aiFullLoading} style={{ width:"100%", background: aiFullLoading ? "rgba(109,40,217,0.3)" : "linear-gradient(135deg,#5b21b6,#9333ea,#c026d3)", border:"none", borderRadius:10, color:"#fff", padding:"13px", fontWeight:800, fontSize:14, cursor: aiFullLoading ? "not-allowed" : "pointer", boxShadow: aiFullLoading ? "none" : "0 4px 20px rgba(139,92,246,0.45)", letterSpacing:"0.03em" }}>
                  {aiFullLoading ? `✨ ${aiStep || "生成中..."}` : "🚀 タイトル・テーマ・本文を一括生成"}
                </button>
                {aiFullLoading && (
                  <div style={{ marginTop:10, display:"flex", alignItems:"center", gap:8 }}>
                    <div style={{ width:"100%", height:3, background:"rgba(255,255,255,0.08)", borderRadius:4, overflow:"hidden" }}>
                      <div style={{ height:"100%", background:"linear-gradient(90deg,#7c3aed,#a855f7,#7c3aed)", backgroundSize:"200% 100%", animation:"shimmer 1.2s infinite", borderRadius:4 }} />
                    </div>
                  </div>
                )}
              </div>

              {/* タイトル（生成後も手動編集可） */}
              <FormLabel>タイトル（自動生成 or 手動入力）</FormLabel>
              <input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder="AIが生成、または手動で入力" style={inputSt} />

              {/* ── 本文のみ個別生成 ── */}
              <FormLabel>🤖 本文のみ再生成（タイトルをもとに）</FormLabel>
              <button onClick={handleAI} disabled={aiLoading || !form.title.trim()} style={{ width:"100%", background: aiLoading ? "rgba(109,40,217,0.2)" : "rgba(109,40,217,0.15)", border:"1px solid rgba(167,139,250,0.22)", borderRadius:10, color: form.title.trim() ? "#c4b5fd" : "#3a2f60", padding:"10px", fontWeight:700, fontSize:12, cursor: (aiLoading || !form.title.trim()) ? "not-allowed" : "pointer", marginBottom:14 }}>
                {aiLoading ? "✨ 生成中..." : "✨ タイトルをもとに本文だけ再生成"}
              </button>

              <FormLabel>本文</FormLabel>
              <textarea value={form.content} onChange={e=>setForm(f=>({...f,content:e.target.value}))} placeholder="AIが生成、または手動で入力…" rows={7} style={{ ...inputSt, resize:"vertical", lineHeight:1.8 }} />

              <FormLabel>メディア(Instagram自動投稿に必須。URL入力 or アップロード or カルーセル生成)</FormLabel>
              <textarea
                value={(form.mediaUrls||[]).join("\n")}
                onChange={e=>setForm(f=>({...f, mediaUrls: e.target.value.split("\n").map(s=>s.trim())}))}
                placeholder={"https://example.com/slide1.jpg\n/media/xxxx.png (アップロードで自動追記)\n(複数行=カルーセル、.mp4はリール動画)"}
                rows={3}
                style={{ ...inputSt, resize:"vertical", lineHeight:1.7, marginBottom:8 }}
              />
              <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:16 }}>
                <label style={{ background:"rgba(96,165,250,0.12)", border:"1px solid rgba(96,165,250,0.35)", borderRadius:9, color:"#60a5fa", padding:"9px 14px", fontWeight:700, fontSize:12, cursor: mediaUploading ? "not-allowed" : "pointer" }}>
                  {mediaUploading ? "⏳ アップロード中…" : "📁 ファイルをアップロード"}
                  <input type="file" multiple accept="image/*,video/*" disabled={mediaUploading} onChange={handleFileUpload} style={{ display:"none" }} />
                </label>
                <button onClick={handleCarousel} disabled={carouselLoading || mediaUploading} style={{ background:"rgba(192,132,252,0.12)", border:"1px solid rgba(192,132,252,0.35)", borderRadius:9, color:"#c084fc", padding:"9px 14px", fontWeight:700, fontSize:12, cursor: carouselLoading ? "not-allowed" : "pointer" }}>
                  {carouselLoading ? "✨ 構成を生成中…" : "🖼 本文からカルーセル画像を生成"}
                </button>
              </div>

              {/* カルーセルプレビュー */}
              {carouselSlides.length > 0 && (
                <div style={{ background:"rgba(192,132,252,0.06)", border:"1px solid rgba(192,132,252,0.25)", borderRadius:14, padding:"14px", marginBottom:16 }}>
                  <div style={{ fontSize:12, fontWeight:800, color:"#c084fc", marginBottom:8 }}>🖼 カルーセルプレビュー ({carouselSlides.length}枚)</div>
                  <div style={{ display:"flex", gap:8, overflowX:"auto", paddingBottom:6, marginBottom:10 }}>
                    {carouselPreviews.map((src, i) => (
                      <img key={i} src={src} alt={`slide ${i+1}`} style={{ width:132, borderRadius:10, border:"1px solid rgba(192,168,255,0.2)", flexShrink:0 }} />
                    ))}
                  </div>
                  <div style={{ display:"flex", gap:8 }}>
                    <button onClick={handleAddCarousel} disabled={mediaUploading} style={{ flex:1, background:"linear-gradient(135deg,#7c3aed,#c084fc)", border:"none", borderRadius:9, color:"#fff", padding:"10px", fontWeight:800, fontSize:12, cursor: mediaUploading ? "not-allowed" : "pointer" }}>
                      {mediaUploading ? "⏳ アップロード中…" : `⬆️ この${carouselSlides.length}枚をメディアに追加`}
                    </button>
                    <button onClick={clearCarousel} style={{ background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:9, color:"#5b4f80", padding:"10px 14px", fontWeight:700, fontSize:12, cursor:"pointer" }}>破棄</button>
                  </div>
                </div>
              )}

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:14 }}>
                <div>
                  <FormLabel>ステータス</FormLabel>
                  <select value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value}))} style={inputSt}>
                    {["下書き","予定","投稿済み"].map(s=><option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <FormLabel>投稿予定日時(「予定」で自動投稿)</FormLabel>
                  <input type="datetime-local" value={form.scheduledAt} onChange={e=>setForm(f=>({...f,scheduledAt:e.target.value}))} style={inputSt} />
                </div>
              </div>

              <FormLabel>制作メモ（内部用）</FormLabel>
              <input value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))} placeholder="狙い・ターゲットの補足など" style={inputSt} />

              <button onClick={save} style={{ width:"100%", background:"linear-gradient(135deg,#5b21b6,#a855f7)", border:"none", borderRadius:12, color:"#fff", padding:"14px", fontWeight:800, fontSize:15, cursor:"pointer", boxShadow:"0 4px 20px rgba(139,92,246,0.3)", marginTop:4 }}>
                {isEditing ? "更新する" : "保存する"} ✨
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        input[type=date]::-webkit-calendar-picker-indicator,
        input[type=datetime-local]::-webkit-calendar-picker-indicator { filter: invert(0.5); }
        select option { background:#1a0533; }
        textarea::-webkit-scrollbar { width:4px; }
        textarea::-webkit-scrollbar-thumb { background:rgba(167,139,250,0.22); border-radius:4px; }
        @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
      `}</style>
    </div>
  );
}

// ── サブコンポーネント ──
function Tag({ color, children }) {
  return <span style={{ background:color+"1a", color, border:`1px solid ${color}33`, borderRadius:6, padding:"2px 9px", fontSize:11, fontWeight:700 }}>{children}</span>;
}
function FChip({ active, color, onClick, children }) {
  return <button onClick={onClick} style={{ background: active ? color+"22" : "rgba(255,255,255,0.04)", border:`1px solid ${active ? color : "rgba(255,255,255,0.08)"}`, borderRadius:7, color: active ? color : "#5b4f80", padding:"5px 11px", fontSize:11, fontWeight:700, cursor:"pointer" }}>{children}</button>;
}
function FormLabel({ children }) {
  return <div style={{ fontSize:11, fontWeight:700, color:"#5b4f80", letterSpacing:"0.08em", marginBottom:7 }}>{children}</div>;
}

// ── Sunoスライダー定義 ──
const STYLE_INFLUENCE_ZONES = [
  { max: 33,  label: "safe zone",       color: "#4ade80" },
  { max: 66,  label: "expected result", color: "#fbbf24" },
  { max: 100, label: "chaos mode",      color: "#fb7185" },
];
const WEIRDNESS_ZONES = [
  { max: 33,  label: "loose",    color: "#4ade80" },
  { max: 66,  label: "moderate", color: "#fbbf24" },
  { max: 100, label: "strong",   color: "#fb7185" },
];
function zoneOf(value, zones) {
  if (typeof value !== "number") return "-";
  return (zones.find(z => value <= z.max) || zones[zones.length - 1]).label;
}

// スライダー推奨値カード（Sunoの「スタイルの影響」「奇抜さ」用）
function SliderCard({ label, value, zones, reason }) {
  const v = Math.max(0, Math.min(100, value));
  const zone = zones.find(z => v <= z.max) || zones[zones.length - 1];
  return (
    <div style={{ background:"rgba(0,0,0,0.25)", border:"1px solid rgba(105,201,208,0.15)", borderRadius:10, padding:"10px 12px" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8, gap:8 }}>
        <span style={{ fontSize:11, fontWeight:800, color:"#69C9D0" }}>{label}</span>
        <span style={{ fontSize:12, fontWeight:800, color:zone.color }}>
          {v} <span style={{ fontSize:10, color:"#5b4f80" }}>/ 100</span>
          <span style={{ marginLeft:8, background:zone.color+"1a", border:`1px solid ${zone.color}44`, borderRadius:6, padding:"2px 8px", fontSize:10, fontWeight:700 }}>{zone.label}</span>
        </span>
      </div>
      {/* ゾーン分割バー + 推奨値マーカー */}
      <div style={{ position:"relative", height:8, borderRadius:6, overflow:"hidden", display:"flex", marginBottom:6 }}>
        {zones.map((z, i) => {
          const prev = i === 0 ? 0 : zones[i-1].max;
          return <div key={z.label} style={{ width:`${z.max - prev}%`, background: z.color + "33" }} />;
        })}
        <div style={{ position:"absolute", left:`calc(${v}% - 5px)`, top:-1, width:10, height:10, borderRadius:"50%", background:zone.color, boxShadow:`0 0 8px ${zone.color}` }} />
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:9, color:"#4a3f70", marginBottom: reason ? 6 : 0 }}>
        {zones.map(z => <span key={z.label} style={{ color: z.label===zone.label ? z.color : "#4a3f70", fontWeight: z.label===zone.label ? 700 : 400 }}>{z.label}</span>)}
      </div>
      {reason && <div style={{ fontSize:10, color:"#6b5fa0", lineHeight:1.6 }}>💡 {reason}</div>}
    </div>
  );
}

// コピー付き素材カード（Suno×TikTokパネル用）
function CopyCard({ k, label, text, hint, copiedKey, onCopy }) {
  if (!text) return null;
  const copied = copiedKey === k;
  return (
    <div style={{ background:"rgba(0,0,0,0.25)", border:"1px solid rgba(105,201,208,0.15)", borderRadius:10, padding:"10px 12px" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6, gap:8 }}>
        <span style={{ fontSize:11, fontWeight:800, color:"#69C9D0" }}>{label}</span>
        <button onClick={() => onCopy(k, text)} style={{ background: copied ? "rgba(74,222,128,0.15)" : "rgba(105,201,208,0.12)", border:`1px solid ${copied ? "rgba(74,222,128,0.4)" : "rgba(105,201,208,0.3)"}`, borderRadius:7, color: copied ? "#4ade80" : "#69C9D0", padding:"4px 12px", fontSize:11, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>
          {copied ? "✅ コピー済" : "📋 コピー"}
        </button>
      </div>
      <div style={{ fontSize:12, color:"#c7d2fe", lineHeight:1.7, whiteSpace:"pre-wrap" }}>{text}</div>
      {hint && <div style={{ fontSize:10, color:"#3a2f60", marginTop:6 }}>💡 {hint}</div>}
    </div>
  );
}

const inputSt = {
  width:"100%", background:"rgba(0,0,0,0.3)", border:"1px solid rgba(167,139,250,0.18)",
  borderRadius:10, color:"#ede9fe", padding:"11px 13px", fontSize:13, marginBottom:14,
  boxSizing:"border-box", outline:"none",
  fontFamily:"'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif",
};
const backBtnSt = { background:"transparent", border:"none", color:"#5b4f80", fontSize:13, cursor:"pointer", marginBottom:14, padding:0, fontWeight:600 };
const tabBtn = (active) => ({
  background: active ? "rgba(139,92,246,0.2)" : "transparent",
  border:`1px solid ${active ? "#a78bfa" : "rgba(255,255,255,0.08)"}`,
  borderRadius:8, color: active ? "#c4b5fd" : "#5b4f80",
  padding:"7px 12px", fontSize:12, fontWeight:700, cursor:"pointer",
});
