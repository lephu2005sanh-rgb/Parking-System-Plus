import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import { cubicBezier } from '../core/viewMath';

/** 'rgba(r,g,b,a)' | '#rrggbb' → { color: Color, alpha } cho vật liệu three. */
export function parseCssColor(css) {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b, a = 1] = m[1].split(',').map((v) => Number(v.trim()));
    return { color: new Color(`rgb(${r},${g},${b})`), alpha: a };
  }
  return { color: new Color(css), alpha: 1 };
}

const SUPERSAMPLE = 4;
const textures = new Map();

/**
 * Mặt trên của khối: ô vuông bo góc có viền (CSS border + border-radius của mockup) và chữ tuỳ chọn ("P").
 * Vẽ một lần vào canvas ×4 rồi dùng lại theo khoá – chỉ vài biến thể màu nên rất ít texture.
 */
export function topTexture({ size, radius, border, ring, fill, letter = '', letterSize = 0, letterColor = '#F5F3FF' }) {
  const key = [size, radius, border, ring, fill, letter].join('|');
  let tex = textures.get(key);
  if (tex) return tex;
  const S = size * SUPERSAMPLE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const k = SUPERSAMPLE;
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.roundRect(0, 0, S, S, radius * k);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(border * k, border * k, S - 2 * border * k, S - 2 * border * k, Math.max(0, radius - border) * k);
  ctx.fill();
  if (letter) {
    ctx.fillStyle = letterColor;
    ctx.font = `800 ${letterSize * k}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, S / 2, S / 2 + letterSize * k * 0.04);
  }
  tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  textures.set(key, tex);
  return tex;
}

// ---------- nhịp vầng sáng (mockup @keyframes pkpulse 2,4 s ease-in-out) ----------

export const PULSE_MS = 2400;
const ease = cubicBezier(0.42, 0, 0.58, 1);
const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 0 → 1 → 0 trong một chu kỳ: scale 1 → 1,5 và opacity .9 → .3. */
export function pulseAt(now) {
  if (reduceMotion) return 0;
  const phase = (now % PULSE_MS) / PULSE_MS;
  return ease(phase < 0.5 ? phase * 2 : 2 - phase * 2);
}

export const PULSE_ENABLED = !reduceMotion;
