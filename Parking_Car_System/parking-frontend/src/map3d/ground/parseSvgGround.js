import { ShapeUtils, Vector2 } from 'three';

/**
 * Đọc SVG nền bản đồ (do tools/map3d sinh ra) thành tam giác tô màu + danh sách chữ, để vẽ bằng WebGL
 * đúng như mockup CSS:
 * - Chỉ cần các thẻ mà công cụ sinh ra: g, defs, path (M/L/H/V/Z), use, rect, circle, polygon, polyline,
 *   text, mask, radialGradient, stop. Đọc bằng regex (không cần DOM) nên chạy được cả trong test Node.
 * - Phần nằm trong <g mask> được gom riêng ("masked") để shader làm mờ dần theo elip như mask của SVG.
 * - Nét vẽ: mỗi đoạn là một hình chữ nhật, khớp nối tròn; đầu mút theo stroke-linecap (mặc định butt
 *   như SVG); stroke-dasharray được cắt thành từng gạch.
 */

/** Bậc nâng giữa các lớp masked (đơn vị = px mặt bằng): lớn hơn độ phân giải depth (~0,04), mắt không thấy. */
export const LAYER_STEP = 0.08;

const TAG = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
const ATTR = /([\w:-]+)="([^"]*)"/g;

function attrs(src) {
  const out = {};
  for (const m of src.matchAll(ATTR)) out[m[1]] = m[2];
  return out;
}

/** '#RRGGBB' → [r,g,b] 0..1 (giữ nguyên giá trị sRGB, shader xuất thẳng ra màn hình). */
export function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** Path gồm M/L/H/V/Z (toạ độ tuyệt đối) → danh sách đường gấp khúc { pts:[[x,y]…], closed }. */
export function parsePathData(d) {
  const lines = [];
  let cur = null;
  let x = 0, y = 0;
  const flush = () => {
    if (!cur) return;
    const { pts } = cur;
    if (cur.closed && pts.length > 2) {
      const [f, l] = [pts[0], pts[pts.length - 1]];
      if (f[0] === l[0] && f[1] === l[1]) pts.pop();
    }
    if (pts.length) lines.push(cur);
    cur = null;
  };
  const add = () => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const last = cur.pts[cur.pts.length - 1];
    if (!last || last[0] !== x || last[1] !== y) cur.pts.push([x, y]);
  };
  for (const [, cmd, args] of d.matchAll(/([MLHVZ])([^MLHVZ]*)/gi)) {
    const c = cmd.toUpperCase();
    if (c === 'Z') { if (cur) cur.closed = true; continue; }
    const n = args.trim() ? args.trim().split(/[\s,]+/).map(Number) : [];
    if (c === 'M') { flush(); cur = { pts: [], closed: false }; }
    if (!cur) cur = { pts: [], closed: false };
    if (c === 'H') for (const v of n) { x = v; add(); }
    else if (c === 'V') for (const v of n) { y = v; add(); }
    else for (let i = 0; i + 1 < n.length; i += 2) { x = n[i]; y = n[i + 1]; add(); }
  }
  flush();
  return lines;
}

/** Cắt đường gấp khúc theo stroke-dasharray thành các gạch (mỗi gạch là một đường hở). */
export function dashPolyline(pts, closed, pattern) {
  const p = pattern.length % 2 ? [...pattern, ...pattern] : pattern;
  if (!(p.reduce((a, b) => a + b, 0) > 0)) return [{ pts, closed }];
  const path = closed ? [...pts, pts[0]] : pts;
  const out = [];
  let k = 0, left = p[0], on = true, dash = [path[0]];
  for (let i = 1; i < path.length; i++) {
    let [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    let len = Math.hypot(bx - ax, by - ay);
    while (len > 1e-9) {
      const step = Math.min(left, len);
      const t = step / len;
      ax += (bx - ax) * t; ay += (by - ay) * t;
      len -= step; left -= step;
      if (on) dash.push([ax, ay]);
      if (left <= 1e-9) {
        if (on && dash.length > 1) out.push({ pts: dash, closed: false });
        on = !on; k = (k + 1) % p.length; left = p[k];
        dash = on ? [[ax, ay]] : [];
      }
    }
  }
  if (on && dash.length > 1) out.push({ pts: dash, closed: false });
  return out;
}

// ---------- tam giác hoá ----------

function fillPolygon(pts, out) {
  if (pts.length < 3) return;
  const contour = pts.map(([x, y]) => new Vector2(x, y));
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
    out.push(pts[a][0], pts[a][1], pts[b][0], pts[b][1], pts[c][0], pts[c][1]);
  }
}

/** Quạt tròn tâm p, bán kính r, từ hướng (ux,uy) quay một góc `sweep` (rad). */
function fan(p, r, ux, uy, sweep, out) {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 10)));
  const a0 = Math.atan2(uy, ux);
  let px = p[0] + r * Math.cos(a0), py = p[1] + r * Math.sin(a0);
  for (let i = 1; i <= n; i++) {
    const a = a0 + (sweep * i) / n;
    const qx = p[0] + r * Math.cos(a), qy = p[1] + r * Math.sin(a);
    out.push(p[0], p[1], px, py, qx, qy);
    px = qx; py = qy;
  }
}

export function strokePolyline(pts, closed, width, out, cap = 'round') {
  const r = width / 2;
  const n = pts.length;
  if (n === 1) { fan(pts[0], r, 1, 0, Math.PI * 2, out); return; }
  const segs = closed ? n : n - 1;
  const dirs = [];
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
    dirs.push([dx, dy]);
    const nx = -dy * r, ny = dx * r;
    out.push(a[0] + nx, a[1] + ny, a[0] - nx, a[1] - ny, b[0] - nx, b[1] - ny);
    out.push(a[0] + nx, a[1] + ny, b[0] - nx, b[1] - ny, b[0] + nx, b[1] + ny);
  }
  // Khớp tròn: chỉ cần lấp phía ngoài chỗ gấp (phía trong đã chồng lên nhau).
  const joins = closed ? n : n - 2;
  for (let j = 0; j < joins; j++) {
    const i = closed ? j : j + 1;
    const d0 = dirs[(i - 1 + segs) % segs], d1 = dirs[i % segs];
    const n0x = -d0[1], n0y = d0[0], n1x = -d1[1], n1y = d1[0];
    const turn = Math.atan2(n0x * n1y - n0y * n1x, n0x * n1x + n0y * n1y);
    if (Math.abs(turn) < 1e-3) continue;
    // n = pháp tuyến bên trái; rẽ trái (turn > 0) thì phía ngoài là bên phải (−n) và ngược lại.
    if (turn > 0) fan(pts[i], r, -n0x, -n0y, turn, out);
    else fan(pts[i], r, n0x, n0y, turn, out);
  }
  if (!closed && cap === 'round') {
    const d0 = dirs[0], d1 = dirs[segs - 1];
    fan(pts[0], r, -d0[1], d0[0], Math.PI, out);
    fan(pts[n - 1], r, d1[1], -d1[0], Math.PI, out);
  }
}

function circlePolygon(cx, cy, r) {
  const n = Math.max(10, Math.min(32, Math.round(r * 3)));
  return Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cy + r * Math.sin((i / n) * Math.PI * 2)]);
}

// ---------- đọc SVG ----------

function readFade(svg) {
  const g = svg.match(/<radialGradient([^>]*)>([\s\S]*?)<\/radialGradient>/);
  if (!g) return null;
  const a = attrs(g[1]);
  const sy = Number((a.gradientTransform || '').match(/scale\(\s*[\d.]+\s+([\d.]+)\s*\)/)?.[1] ?? 1);
  const r = Number(a.r);
  const stops = [...g[2].matchAll(/<stop([^>]*)>/g)].map((m) => {
    const s = attrs(m[1]);
    return [Number(s.offset), hexRgb(s['stop-color'])[0]];
  });
  return { cx: Number(a.cx), cy: Number(a.cy), rx: r, ry: r * sy, stops };
}

/** Độ mờ của mask tại điểm (x,y) – cùng công thức với shader, dùng cho chữ. */
export function fadeAt(fade, x, y) {
  if (!fade) return 1;
  const r = Math.hypot((x - fade.cx) / fade.rx, (y - fade.cy) / fade.ry);
  const s = fade.stops;
  if (r <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) {
    if (r <= s[i][0]) return s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * (r - s[i - 1][0])) / Math.max(s[i][0] - s[i - 1][0], 1e-5);
  }
  return s[s.length - 1][1];
}

/**
 * @returns {{ masked: {pos, col, y}, plain: {pos, col, y}, maskedHeight: number, texts: object[], fade: object|null }}
 *   pos: các cặp (x,y) trên mặt bằng; col: màu RGB cho từng đỉnh; y: độ nâng từng đỉnh (bậc lớp).
 *   Lớp masked được xếp NGƯỢC thứ tự vẽ: shader dùng depth "less" để lớp trên chiếm điểm ảnh trước,
 *   nhờ vậy cả nhóm mờ dần như một khối (giống mask SVG) thay vì các lớp chồng mờ cộng dồn.
 */
export function parseSvgGround(svg) {
  const defs = new Map();
  for (const m of svg.matchAll(/<path((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)) {
    const a = attrs(m[1]);
    if (a.id) defs.set(a.id, a.d);
  }

  const ops = { masked: [], plain: [] };
  const texts = [];
  const stack = [{ fill: 'black', stroke: 'none', width: 1, masked: false, skip: false }];
  const top = () => stack[stack.length - 1];

  const paint = (style, lines, kind) => {
    const target = style.masked ? ops.masked : ops.plain;
    if (style.fill && style.fill !== 'none' && style.fill.startsWith('#') && kind !== 'line') {
      const tri = [];
      for (const l of lines) fillPolygon(l.pts, tri);
      if (tri.length) target.push({ color: hexRgb(style.fill), tri });
    }
    if (style.stroke && style.stroke !== 'none' && style.stroke.startsWith('#') && style.width > 0) {
      const tri = [];
      const dash = style.dash && style.dash !== 'none' ? style.dash.split(/[\s,]+/).map(Number) : null;
      const cap = style.cap === 'round' ? 'round' : 'butt';
      for (const l of lines) {
        for (const part of dash ? dashPolyline(l.pts, l.closed, dash) : [l]) {
          strokePolyline(part.pts, part.closed, style.width, tri, cap);
        }
      }
      if (tri.length) target.push({ color: hexRgb(style.stroke), tri });
    }
  };

  const styled = (base, a) => ({
    ...base,
    fill: a.fill ?? base.fill,
    stroke: a.stroke ?? base.stroke,
    width: a['stroke-width'] != null ? Number(a['stroke-width']) : base.width,
    dash: a['stroke-dasharray'] ?? base.dash,
    cap: a['stroke-linecap'] ?? base.cap,
  });

  TAG.lastIndex = 0;
  let m;
  while ((m = TAG.exec(svg))) {
    const [, closing, name, rawAttrs, selfClose] = m;
    const tag = name.toLowerCase();
    if (closing) {
      if (['g', 'defs', 'mask', 'radialgradient', 'svg'].includes(tag)) stack.pop();
      continue;
    }
    const a = attrs(rawAttrs);
    const cur = top();
    if (tag === 'svg') { stack.push(cur); continue; }
    if (tag === 'g' || tag === 'defs' || tag === 'mask' || tag === 'radialgradient') {
      const next = styled(cur, a);
      if (a.mask) next.masked = true;
      if (tag !== 'g') next.skip = true;
      if (!selfClose) stack.push(next);
      continue;
    }
    if (cur.skip) continue;
    const st = styled(cur, a);
    if (tag === 'path' && a.d) paint(st, parsePathData(a.d), 'path');
    else if (tag === 'use') {
      const d = defs.get((a.href || a['xlink:href'] || '').replace('#', ''));
      if (d) paint(st, parsePathData(d), 'path');
    } else if (tag === 'rect') {
      const x = Number(a.x || 0), y = Number(a.y || 0), w = Number(a.width), h = Number(a.height);
      paint(st, [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }], 'rect');
    } else if (tag === 'polygon' || tag === 'polyline') {
      const n = (a.points || '').trim().split(/[\s,]+/).map(Number);
      const pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
      paint(st, [{ pts, closed: tag === 'polygon' }], tag === 'polygon' ? 'path' : 'line');
    } else if (tag === 'circle') {
      paint(st, [{ pts: circlePolygon(Number(a.cx), Number(a.cy), Number(a.r)), closed: true }], 'circle');
    } else if (tag === 'text') {
      const end = svg.indexOf('</text>', TAG.lastIndex);
      const content = svg.slice(TAG.lastIndex, end).replace(/<[^>]+>/g, '');
      TAG.lastIndex = end + 7;
      const rot = (a.transform || '').match(/rotate\(\s*(-?[\d.]+)/);
      const tr = (a.transform || '').match(/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/);
      texts.push({
        x: tr ? Number(tr[1]) : Number(a.x), y: tr ? Number(tr[2]) : Number(a.y), text: content,
        size: Number(a['font-size'] || 16), weight: Number(a['font-weight'] || 400),
        letterSpacing: Number(a['letter-spacing'] || 0), color: a.fill || cur.fill,
        rotate: rot ? Number(rot[1]) : 0, masked: cur.masked,
      });
    }
  }

  // lift(k): độ nâng của lớp thứ k trong danh sách (đỉnh nằm ở y = lift).
  const pack = (list, lift) => {
    let n = 0;
    for (const o of list) n += o.tri.length;
    const pos = new Float32Array(n);
    const col = new Float32Array((n / 2) * 3);
    const y = new Float32Array(n / 2);
    let i = 0, j = 0;
    list.forEach((o, k) => {
      pos.set(o.tri, i);
      y.fill(lift(k), i / 2, (i + o.tri.length) / 2);
      for (let v = 0; v < o.tri.length / 2; v++, j += 3) col.set(o.color, j);
      i += o.tri.length;
    });
    return { pos, col, y };
  };

  // Lớp masked đã đảo (trên cùng đứng đầu): lớp càng trên nâng càng cao một bậc LAYER_STEP, để phép
  // so depth "less" phân định rõ lớp nào thắng (các lớp đồng phẳng tuyệt đối cho depth nội suy lệch
  // vài bit giữa các tam giác → lớp dưới lốm đốm đè lên lớp trên).
  const masked = ops.masked.reverse();
  return {
    masked: pack(masked, (k) => (masked.length - 1 - k) * LAYER_STEP),
    plain: pack(ops.plain, () => 0),
    maskedHeight: masked.length * LAYER_STEP,
    texts,
    fade: readFade(svg),
  };
}
