// カルーセルスライドをブラウザのCanvasで画像化する。
// サーバ側で描画せずブラウザで描くことで、日本語フォント・絵文字が
// OSのフォントでそのまま綺麗にレンダリングされる。

export const SLIDE_W = 1080;
export const SLIDE_H = 1350; // Instagramフィードの縦長 4:5

const FONT = "'Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',sans-serif";

// 日本語向けに文字単位で折り返す(明示的な改行は維持)
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const para of String(text || "").split("\n")) {
    let line = "";
    for (const ch of para) {
      if (line && ctx.measureText(line + ch).width > maxWidth) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawStars(ctx) {
  const stars = [
    [120, 200, 30], [940, 160, 22], [180, 1130, 22],
    [900, 1180, 30], [540, 90, 16], [80, 660, 16], [1000, 700, 16],
  ];
  ctx.save();
  ctx.fillStyle = "rgba(196,181,253,0.18)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [x, y, size] of stars) {
    ctx.font = `${size}px ${FONT}`;
    ctx.fillText("✦", x, y);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// slide: { kind: "cover"|"body"|"cta", heading, body }
export function renderSlide(slide, index, total) {
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext("2d");

  // 背景グラデーション(アプリと同じ世界観)
  const g = ctx.createLinearGradient(0, 0, SLIDE_W, SLIDE_H);
  g.addColorStop(0, "#1a0533");
  g.addColorStop(0.55, "#0d0d1a");
  g.addColorStop(1, "#0a1628");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
  drawStars(ctx);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = SLIDE_W / 2;

  // ブランドラベル
  ctx.fillStyle = "#5b4f80";
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText("🔮 DIVINATION × COUNSELING", cx, 110);

  const isCover = slide.kind === "cover";
  const isCta = slide.kind === "cta";
  const accent = isCta ? "#fcd34d" : "#c4b5fd";

  // 見出し・本文のレイアウト計算
  const headingSize = isCover ? 76 : 62;
  const headingLH = headingSize * 1.5;
  const bodySize = isCover ? 38 : 42;
  const bodyLH = bodySize * 1.85;

  ctx.font = `bold ${headingSize}px ${FONT}`;
  const headingLines = wrapText(ctx, slide.heading, 880);
  ctx.font = `${bodySize}px ${FONT}`;
  const bodyLines = wrapText(ctx, slide.body, 820);

  const gap = 70;
  const totalH = headingLines.length * headingLH + gap + bodyLines.length * bodyLH;
  let y = (SLIDE_H - totalH) / 2 + headingSize;

  // 見出し
  ctx.fillStyle = accent;
  ctx.font = `bold ${headingSize}px ${FONT}`;
  for (const line of headingLines) {
    ctx.fillText(line, cx, y);
    y += headingLH;
  }
  y += gap - headingLH + bodyLH;

  // CTAスライドは本文を枠で囲って行動喚起を目立たせる
  if (isCta && bodyLines.length > 0) {
    const boxTop = y - bodySize - 46;
    const boxH = bodyLines.length * bodyLH + 92;
    ctx.save();
    roundRect(ctx, 100, boxTop, SLIDE_W - 200, boxH, 28);
    ctx.fillStyle = "rgba(252,211,77,0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(252,211,77,0.5)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // 本文
  ctx.fillStyle = isCover ? "#a99fd0" : "#ede9fe";
  ctx.font = `${bodySize}px ${FONT}`;
  for (const line of bodyLines) {
    ctx.fillText(line, cx, y);
    y += bodyLH;
  }

  // ページインジケータ
  const dotsY = SLIDE_H - 90;
  const dotGap = 30;
  const startX = cx - ((total - 1) * dotGap) / 2;
  for (let i = 0; i < total; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * dotGap, dotsY, i === index ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i === index ? accent : "rgba(196,181,253,0.3)";
    ctx.fill();
  }

  // 最終ページ以外はスワイプ誘導
  if (index < total - 1) {
    ctx.fillStyle = "rgba(196,181,253,0.55)";
    ctx.font = `600 30px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("スワイプ →", SLIDE_W - 70, dotsY + 10);
  }

  return canvas;
}
