// Vẽ hình ô đỗ bằng canvas, đúng chi tiết CSS của mockup (Main.dc.html – .pk-slot):
// - stateAtlas: mỗi trạng thái một ô 34×62 (nền/kẻ sọc, viền, dải màu đáy, biểu tượng). 6 ô, vẽ một lần.
// - codeAtlas: mã ô ("A01"…) chữ trắng làm mặt nạ, shader tô theo màu chữ của trạng thái.
// Nhờ tách hai atlas, đổi trạng thái ô chỉ đổi thuộc tính instance – không vẽ lại / tải lại texture.
import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import { SLOT_H, SLOT_W, ST, STATE_KEYS } from './lotModel';

/** Độ phân giải atlas: 4 px texture / 1 px mặt bằng (sắc nét tới zoom 2,6 trên màn hình dpr 2). */
export const ART_SCALE = 4;
const PAD = 2;
const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';

export const STATE_CELL = { w: SLOT_W + PAD * 2, h: SLOT_H + PAD * 2 };
/** Dải chữ mã ô: top 4 px, cao 10 px (line-height 1) → lấy dư 2..16 px của ô. */
export const CODE_BAND = { y0: 2, y1: 16 };
export const CODE_CELL = { w: SLOT_W + PAD * 2, h: CODE_BAND.y1 - CODE_BAND.y0 + PAD * 2 };
export const CODE_COLS = 15;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** repeating-linear-gradient(135deg, a 0 5px, b 5px 10px) trong khung w×h. */
function hatch(ctx, w, h, a, b) {
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = b;
  ctx.lineWidth = 5;
  const k = Math.SQRT2;
  for (let t = 0; t < (w + h) / k + 10; t += 10) {
    const c = (t + 7.5) * k; // đường x + y = c (giữa dải màu b)
    ctx.beginPath();
    ctx.moveTo(c + 10, -10);
    ctx.lineTo(-10, c + 10);
    ctx.stroke();
  }
}

function drawIcon(ctx, key) {
  if (key === 'A') {
    ctx.fillStyle = 'rgba(34,197,94,.22)';
    ctx.beginPath(); ctx.arc(16, 33, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22C55E';
    ctx.beginPath(); ctx.arc(16, 33, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F0FDF4';
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('P', 16, 33.5);
  } else if (key === 'H') {
    // đồng hồ 14×14 ở giữa, top 19 (giữ chỗ – FRS-22)
    ctx.save();
    ctx.translate(SLOT_W / 2 - 7, 19);
    ctx.scale(14 / 24, 14 / 24);
    ctx.fillStyle = '#FFFBEB'; ctx.strokeStyle = '#D97706'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(12, 12, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(12, 7); ctx.lineTo(12, 12); ctx.lineTo(15, 14); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = ST.H.ink;
    ctx.font = `800 9.5px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('GIỮ', SLOT_W / 2, 36);
  } else if (key === 'R') {
    roundRect(ctx, 3.75, 18.75, 23.5, 30.5, 4.5);
    ctx.fillStyle = 'rgba(239,246,255,.7)'; ctx.fill();
    ctx.setLineDash([3, 2]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#3B82F6'; ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#2563EB';
    ctx.font = `800 7.5px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ĐẶT', 15.5, 34);
  } else if (key === 'O') {
    // bóng xe dưới mô hình xe 3D (xe vẽ bằng mesh riêng)
    roundRect(ctx, 6.46, 13.62, 21.08, 43.4, 5);
    ctx.fillStyle = 'rgba(31,42,85,.16)'; ctx.fill();
  } else if (key === 'M') {
    ctx.save();
    ctx.translate(7, 24);
    ctx.scale(18 / 24, 18 / 24);
    ctx.fillStyle = '#F97316';
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(19, 20); ctx.lineTo(5, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FFF7ED'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8.6, 11); ctx.lineTo(15.4, 11); ctx.moveTo(7.4, 15); ctx.lineTo(16.6, 15); ctx.stroke();
    ctx.fillStyle = '#64748B';
    roundRect(ctx, 3, 19, 18, 3, 1.5); ctx.fill();
    ctx.restore();
  }
}

function texture(canvas) {
  const t = new CanvasTexture(canvas);
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.flipY = false; // toạ độ v tính từ trên xuống như canvas
  return t;
}

/** Atlas trạng thái: ô thứ k = STATE_KEYS[k]. */
export function createStateAtlas() {
  const S = ART_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = STATE_CELL.w * STATE_KEYS.length * S;
  canvas.height = STATE_CELL.h * S;
  const ctx = canvas.getContext('2d');
  STATE_KEYS.forEach((key, k) => {
    const st = ST[key];
    ctx.save();
    ctx.scale(S, S);
    ctx.translate(k * STATE_CELL.w + PAD, PAD);
    roundRect(ctx, 0, 0, SLOT_W, SLOT_H, 6);
    ctx.save();
    ctx.clip();
    if (st.hatch) hatch(ctx, SLOT_W, SLOT_H, st.bg, st.hatch);
    else { ctx.fillStyle = st.bg; ctx.fillRect(0, 0, SLOT_W, SLOT_H); }
    ctx.fillStyle = st.strip;
    ctx.fillRect(0, SLOT_H - 5, SLOT_W, 5);
    ctx.restore();
    roundRect(ctx, 0.75, 0.75, SLOT_W - 1.5, SLOT_H - 1.5, 5.25);
    ctx.lineWidth = 1.5; ctx.strokeStyle = st.line; ctx.stroke();
    drawIcon(ctx, key);
    ctx.restore();
  });
  return texture(canvas);
}

/** Atlas mã ô: ô thứ i (theo thứ tự twin) chứa chữ codes[i], trắng trên nền trong suốt. */
export function createCodeAtlas(codes) {
  const S = ART_SCALE;
  const rows = Math.ceil(codes.length / CODE_COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CODE_CELL.w * CODE_COLS * S;
  canvas.height = CODE_CELL.h * rows * S;
  const ctx = canvas.getContext('2d');
  ctx.scale(S, S);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.1px';
  codes.forEach((code, i) => {
    const cx = (i % CODE_COLS) * CODE_CELL.w + PAD + SLOT_W / 2;
    const cy = Math.floor(i / CODE_COLS) * CODE_CELL.h + PAD + (4 + 5 - CODE_BAND.y0);
    ctx.fillText(code, cx, cy + 0.5);
  });
  return { texture: texture(canvas), rows };
}

/** Viền chọn (inset −5, bo 9, nét 3 #6366F1, quầng #818CF8) hoặc viền hover (vòng 2 px #818CF8). */
export function createOutlineTexture(kind) {
  const S = ART_SCALE;
  const m = 14; // lề cho quầng sáng
  const canvas = document.createElement('canvas');
  canvas.width = (SLOT_W + m * 2) * S;
  canvas.height = (SLOT_H + m * 2) * S;
  const ctx = canvas.getContext('2d');
  ctx.scale(S, S);
  ctx.translate(m, m);
  if (kind === 'selected') {
    ctx.shadowColor = '#818CF8';
    ctx.shadowBlur = 16 * S;
    roundRect(ctx, -3.5, -3.5, SLOT_W + 7, SLOT_H + 7, 7.5);
    ctx.lineWidth = 3; ctx.strokeStyle = '#6366F1'; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.stroke();
  } else {
    ctx.shadowColor = 'rgba(79,70,229,.25)';
    ctx.shadowBlur = 14 * S;
    ctx.shadowOffsetY = 6 * S;
    roundRect(ctx, -1, -1, SLOT_W + 2, SLOT_H + 2, 7);
    ctx.lineWidth = 2; ctx.strokeStyle = '#818CF8'; ctx.stroke();
  }
  const t = texture(canvas);
  return { texture: t, w: SLOT_W + m * 2, h: SLOT_H + m * 2 };
}

/**
 * Huy hiệu sạc EV 16×16 dạng mặt nạ 2 kênh: R = hình tròn (shader tô màu nền theo instance),
 * G = tia sét 10×10 (shader tô #F0F9FF).
 */
export function createEvTexture() {
  const S = ART_SCALE * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16 * S;
  const ctx = canvas.getContext('2d');
  ctx.scale(S, S);
  ctx.fillStyle = '#FF0000';
  ctx.beginPath(); ctx.arc(8, 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFFF00';
  ctx.save();
  ctx.translate(3, 3);
  ctx.scale(10 / 24, 10 / 24);
  ctx.beginPath();
  ctx.moveTo(13, 2); ctx.lineTo(4, 14); ctx.lineTo(11, 14); ctx.lineTo(10, 22); ctx.lineTo(19, 10); ctx.lineTo(12, 10); ctx.closePath();
  ctx.fill();
  ctx.restore();
  return texture(canvas);
}
