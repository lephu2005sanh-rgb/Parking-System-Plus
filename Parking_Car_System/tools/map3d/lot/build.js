// Dựng mockup bãi xe ĐH FPT HCM dạng chữ U úp ngược ôm viền khuôn viên, đỗ song song, Cổng 1 vào / Cổng 2 ra.
// Tọa độ mặt bằng: 1 px = 0.1 m. Trục x chạy dọc Đường D1 (Cổng 1 -> Cổng 2), trục y hướng ra Đường D1.
const fs = require('fs');
const path = require('path');
const dir = process.argv[2] || path.join(__dirname, 'src');
const msbPath = process.argv[3] || path.join(dir, 'near.jsonl');
const outDir = process.argv[4] || path.join(__dirname, '..', 'out');
fs.mkdirSync(outDir, { recursive: true });
const J = (f) => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8')).elements;
const ROADS = J('roads.json'), WATER = J('water.json'), AREA = J('area.json'), OSMB = J('fpt.json').filter((e) => e.tags && e.tags.building);
const MSB = fs.readFileSync(msbPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).geometry.coordinates[0]);
const r = Math.round, r1 = (v) => Math.round(v * 10) / 10;
// ---- Hệ tọa độ
const lat0 = 10.84142, lon0 = 106.81007, ky = 111320, kx = 111320 * Math.cos(lat0 * Math.PI / 180);
const M = (lat, lon) => [(lon - lon0) * kx, -(lat - lat0) * ky];
const G1 = M(10.8416112, 106.8090778), G2 = M(10.8405171, 106.8102214); // 2 điểm entrance trên ranh giới (OSM)
const U = (() => { const d = [G2[0] - G1[0], G2[1] - G1[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; })();
const V = [U[1], -U[0]];
const UV = (m) => { const a = m[0] - G1[0], b = m[1] - G1[1]; return [a * U[0] + b * U[1], a * V[0] + b * V[1]]; };
const SC = 10, PX = ([u, v]) => [(u + 14) * SC, (130 - v) * SC];
const LL = (lat, lon) => PX(UV(M(lat, lon)));
const W = 2000, H = 1340, CX = W / 2, CY = H / 2;
// hướng Bắc: vector (0,-1) thế giới -> (du,dv) -> px (du*SC, -dv*SC)
const nb = (() => { const du = -U[1], dv = -V[1]; const dx = du * SC, dy = -dv * SC; return Math.atan2(dx, -dy) * 180 / Math.PI; })();
// ---- Ranh giới khuôn viên (OSM) và làn chữ U úp ngược
const CAMPUS = [[10.842362, 106.809700], [10.841563, 106.810687], [10.841270, 106.811049], [10.840474, 106.810267], [10.840517, 106.810221], [10.841611, 106.809078], [10.841656, 106.809031]].map(([a, b]) => LL(a, b));
const LANE_UV = [[0, 0], [-2.45, 100.88], [173.94, 115.6], [174.5, 0]]; // tim làn, lùi 7 m vào trong ranh giới
// Đỗ chéo 60° sâu ~8,6 m tính từ tim làn -> lùi tim làn thêm 3 m vào trong (tổng ~10 m từ ranh).
// Chiều chạy: vào Cổng 1 (góc nam, đầu u lớn) -> cạnh phải -> cạnh trên -> cạnh trái -> ra Cổng 2 (góc tây).
const LANE_IN = (() => {
  const P = LANE_UV, C = [86, 60], EXTRA = 5, L = [];
  for (let i = 0; i < 3; i++) {
    const a = P[i], b = P[i + 1], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l];
    let n = [-u[1], u[0]];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if ((C[0] - m[0]) * n[0] + (C[1] - m[1]) * n[1] < 0) n = [-n[0], -n[1]];
    L.push({ p: [a[0] + n[0] * EXTRA, a[1] + n[1] * EXTRA], u });
  }
  const X = (A, B) => { const den = A.u[0] * B.u[1] - A.u[1] * B.u[0], dx = B.p[0] - A.p[0], dy = B.p[1] - A.p[1], t = (dx * B.u[1] - dy * B.u[0]) / den; return [A.p[0] + A.u[0] * t, A.p[1] + A.u[1] * t]; };
  const atV0 = (A) => { const t = -A.p[1] / A.u[1]; return [A.p[0] + A.u[0] * t, 0]; };
  return [atV0(L[0]), X(L[0], L[1]), X(L[1], L[2]), atV0(L[2])];
})();
const LANE = LANE_IN.slice().reverse().map(PX).map((p) => p.map(r1));
// ---- Đường công cộng (OSM) trong hệ mới
const WID = { service: 4, living_street: 5, trunk: 12, primary: 9, primary_link: 6, secondary: 8, tertiary: 8, tertiary_link: 6, residential: 7, unclassified: 6 };
const FILL = { service: '#CDD3EF', living_street: '#C8CFEC', trunk: '#A3ADDA', primary: '#A9B3DC', primary_link: '#B3BCE1', secondary: '#B3BCE1', tertiary: '#B8C0E3', tertiary_link: '#BCC4E5', residential: '#C3CAE8', unclassified: '#C3CAE8' };
const RANK = { service: -1, living_street: -1, residential: 0, unclassified: 0, tertiary_link: 1, tertiary: 2, primary_link: 3, secondary: 3, primary: 4, trunk: 5 };
const R = 420, dM = (p) => Math.hypot(p[0] - CX, p[1] - CY) / SC;
const roads = ROADS.map((e) => ({ t: e.tags.highway, name: e.tags.name || '', pts: e.geometry.map((g) => LL(g.lat, g.lon)) }))
  .filter((w) => WID[w.t] && w.pts.some((p) => dM(p) < R * 1.15)).sort((a, b) => RANK[a.t] - RANK[b.t]);
function hitDown(x, y0) { // giao điểm gần nhất phía dưới (hướng ra Đường D1)
  let best = 1e9;
  for (const w of roads) for (let i = 0; i < w.pts.length - 1; i++) {
    const a = w.pts[i], b = w.pts[i + 1];
    if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
    const y = a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
    if (y > y0 && y < best) best = y;
  }
  return r(best);
}
const g1Road = hitDown(LANE[0][0], LANE[0][1]), g2Road = hitDown(LANE[3][0], LANE[3][1]);
// ---- Ô đỗ song song hai bên làn
const segs = [];
let cum = 0;
for (let i = 0; i < 3; i++) {
  const a = LANE[i], b = LANE[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  segs.push({ a, b, len, d, nL: [d[1], -d[0]], cum });
  cum += len;
}
const ZONES = ['A', 'B', 'C'];
const MARG = [[180, 160], [160, 160], [160, 180]];
const SW = 34, SL = 62, ANG = 60 * Math.PI / 180, PITCH = 42, HALF_LANE = 30;
const CEN = (() => { const xs = CAMPUS.map((p) => p[0]), ys = CAMPUS.map((p) => p[1]); return [xs.reduce((a, b) => a + b) / xs.length, ys.reduce((a, b) => a + b) / ys.length]; })();
const raw = [];
const turnDir = [];
segs.forEach((s, i) => {
  if (i > 0) { const p = segs[i - 1].d; turnDir.push(p[0] * s.d[1] - p[1] * s.d[0] > 0 ? 'phải' : 'trái'); }
  const mid = [s.a[0] + s.d[0] * s.len / 2, s.a[1] + s.d[1] * s.len / 2];
  const outN = (mid[0] - CEN[0]) * s.nL[0] + (mid[1] - CEN[1]) * s.nL[1] > 0 ? s.nL : [-s.nL[0], -s.nL[1]];
  const outIsLeft = outN === s.nL;
  // chiều sâu vuông góc của tâm ô: mép gần chạm mép làn
  const perp = HALF_LANE + Math.sin(ANG) * SL / 2 + Math.cos(ANG) * SW / 2;
  let n = 0;
  for (let t = MARG[i][0]; t <= s.len - MARG[i][1]; t += PITCH) {
    n++;
    for (const outer of [true, false]) {
      const nn = outer ? outN : [-outN[0], -outN[1]];
      const c = [s.a[0] + s.d[0] * t + nn[0] * perp, s.a[1] + s.d[1] * t + nn[1] * perp];
      // trục ô (từ làn vào trong ô) nghiêng theo chiều chạy -> xe tiến thẳng vào
      const ax = [Math.cos(ANG) * s.d[0] + Math.sin(ANG) * nn[0], Math.cos(ANG) * s.d[1] + Math.sin(ANG) * nn[1]];
      const ang = Math.atan2(ax[0], -ax[1]) * 180 / Math.PI;
      const right = outer ? !outIsLeft : outIsLeft;
      raw.push({ cx: r1(c[0]), cy: r1(c[1]), a: r1(ang), z: ZONES[i], seg: i, st: r1(s.cum + t), outer, right, num: n * 2 - (outer ? 1 : 0), ax });
    }
  }
});
// kiểm tra: mọi góc ô nằm trong ranh khuôn viên
let outside = 0;
const inPoly0 = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
for (const q of raw) { const a = q.ax, b = [-a[1], a[0]]; for (const [p, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!inPoly0([q.cx + a[0] * p * SL / 2 + b[0] * w * SW / 2, q.cy + a[1] * p * SL / 2 + b[1] * w * SW / 2], CAMPUS)) { outside++; break; } }
// trạng thái minh họa (cố định, giả lập)
let seed = 7;
const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const ST = raw.map(() => { const x = rnd(); return x < 0.44 ? 'A' : x < 0.76 ? 'O' : x < 0.85 ? 'R' : x < 0.95 ? 'H' : 'M'; });
const cSlots = raw.filter((s) => s.z === 'C' && s.outer);
const evSet = new Set(cSlots.slice(-6).map((s) => raw.indexOf(s)));
const SLOTS = raw.map((s, i) => [s.cx, s.cy, s.a, s.z + '-' + String(s.num).padStart(2, '0'), s.seg, s.outer ? 1 : 0, s.st, ST[i], evSet.has(i) ? 1 : 0, s.right ? 1 : 0]);
let defSel = raw.findIndex((s, i) => s.z === 'B' && ST[i] === 'A' && s.num > 18);
// ---- Mũi tên một chiều trên làn + nhãn zone sơn trên làn
const arrows = [];
// bỏ mũi tên lặp trên làn: chiều chạy đã thể hiện bằng biển cổng và đường dẫn
// nhãn zone đặt phía trong khuôn viên, cách tim làn 150 px (ngoài dãy ô phía trong) -> không đè làn và đường dẫn
const zoneTxt = segs.map((s, i) => {
  const t = s.len * 0.5, ang = Math.atan2(s.d[1], s.d[0]) * 180 / Math.PI; let a = ang; if (a > 90) a -= 180; if (a < -90) a += 180;
  const m = [s.a[0] + s.d[0] * t, s.a[1] + s.d[1] * t];
  const inN = (CEN[0] - m[0]) * s.nL[0] + (CEN[1] - m[1]) * s.nL[1] > 0 ? s.nL : [-s.nL[0], -s.nL[1]];
  return [r1(m[0] + inN[0] * 150), r1(m[1] + inN[1] * 150), r1(a), 'ZONE ' + ZONES[i]];
});
// ---- Bối cảnh: nước, khu đất, khối nhà (Microsoft) + tên (OSM)
const pstr = (pts) => pts.map((p) => r(p[0]) + ',' + r(p[1])).join(' ');
const dstr = (pts) => 'M' + pts.map((p) => r(p[0]) + ' ' + r(p[1])).join('L');
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
const centroid = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const water = [];
for (const e of WATER) { const t = e.tags || {}; if (!e.geometry) continue; const pts = e.geometry.map((g) => LL(g.lat, g.lon)); if (t.natural === 'water') water.push({ poly: pts, name: t.name }); else if (t.waterway) water.push({ line: pts, name: t.name, w: t.waterway === 'river' ? 16 : 5 }); }
// Khu đất theo OSM (tông màu như bản đồ nền: trường học tím nhạt, công nghiệp xám tím, cây xanh lục nhạt).
// Bỏ khu chứa tâm khuôn viên (chính là ĐH FPT – mặt bằng bãi đã vẽ riêng) và sân bóng trong khuôn viên.
const AREA_FILL = (t) => (t.landuse === 'grass' || t.landuse === 'meadow' || t.natural === 'grassland' || t.leisure === 'park') ? '#CDE8C3'
  : (t.amenity === 'university' || t.amenity === 'college' || t.amenity === 'school') ? '#E9E3F7'
  : t.landuse === 'industrial' ? '#E3E6F2'
  : t.landuse === 'construction' ? '#ECE6DA'
  : (t.amenity === 'fire_station' || t.amenity === 'hospital') ? '#F4E2E6'
  : t.leisure === 'swimming_pool' ? '#AFD3F2' : null;
const areaItems = [];
const areaNames = [];
const seen = new Set();
for (const e of AREA.concat(J('fpt.json'))) {
  const t = e.tags || {}; if (!e.geometry || seen.has(e.id)) continue;
  seen.add(e.id);
  const pts = e.geometry.map((g) => LL(g.lat, g.lon)); if (!pts.some((p) => dM(p) < R)) continue;
  if (inPoly([CX, CY], pts) || pts.every((p) => inPoly(p, CAMPUS))) continue;
  const c = centroid(pts);
  if (t.leisure === 'pitch') { if (!inPoly(c, CAMPUS)) areaItems.push({ a: area(pts), p: pstr(pts), fill: '#B5E2BC', line: '#EEF1FB' }); continue; }
  const fill = AREA_FILL(t); if (!fill) continue;
  areaItems.push({ a: area(pts), p: pstr(pts), fill });
  if (t.name && dM(c) < R * 0.9) areaNames.push({ name: t.name, c });
}
// khu lớn vẽ trước, khu nhỏ (sân, hồ bơi, bãi cỏ) đè lên
const areas = areaItems.sort((a, b) => b.a - a.a);
const named = OSMB.filter((e) => e.tags.name).map((e) => ({ name: e.tags.name, c: centroid(e.geometry.map((g) => LL(g.lat, g.lon))) }));
const PAL = [['237,233,254', '204,197,240', '186,178,232'], ['255,232,220', '242,200,180', '232,182,158'], ['221,243,234', '186,226,210', '163,212,192'], ['220,235,255', '186,210,244', '164,193,236']];
const blds = []; let k = 0;
for (const ring of MSB) {
  let pts = ring.map((p) => LL(p[1], p[0])); pts = pts.slice(0, -1);
  const c = centroid(pts), d = dM(c); if (d > R) continue;
  if (pts.some((p) => inPoly(p, CAMPUS))) { console.log('building inside campus skipped'); continue; }
  const am2 = area(pts) / (SC * SC), hm = am2 < 300 ? 7 : am2 < 1500 ? 11 : am2 < 5000 ? 16 : 20;
  const alpha = d < 140 ? 1 : Math.max(0, 1 - (d - 140) / (R - 140)); if (alpha < 0.08) continue;
  const n = named.find((o) => inPoly(o.c, pts));
  blds.push({ pts, c, h: r(hm * SC), alpha, pal: PAL[k++ % PAL.length], name: n ? n.name : '' });
}
// Bổ sung khối nhà OSM mà dữ liệu Microsoft chưa có (không trùng khối nào, không nằm trong khuôn viên).
for (const e of OSMB) {
  const pts = e.geometry.map((g) => LL(g.lat, g.lon)); if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3) continue;
  const c = centroid(pts), d = dM(c); if (d > R) continue;
  if (pts.some((p) => inPoly(p, CAMPUS))) continue;
  if (blds.some((b) => inPoly(c, b.pts) || inPoly(b.c, pts))) continue;
  const lv = Number(e.tags['building:levels']);
  const am2 = area(pts) / (SC * SC), hm = lv ? lv * 3.5 : am2 < 300 ? 7 : am2 < 1500 ? 11 : am2 < 5000 ? 16 : 20;
  const alpha = d < 140 ? 1 : Math.max(0, 1 - (d - 140) / (R - 140)); if (alpha < 0.08) continue;
  blds.push({ pts, c, h: r(hm * SC), alpha, pal: PAL[k++ % PAL.length], name: e.tags.name || '' });
}
// Tên khu (trường, khu công nghiệp…) như nhãn địa điểm trên bản đồ; bỏ tên trùng với tên toà nhà.
const placeLabels = [];
for (const a of areaNames) if (!placeLabels.some((l) => l.name === a.name) && !blds.some((b) => b.name === a.name)) placeLabels.push(a);
const lab = {};
for (const w of roads) if (w.name && !/Ngã Tư/.test(w.name)) for (let i = 0; i < w.pts.length - 1; i++) {
  const a = w.pts[i], b = w.pts[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (dM(m) > R * 0.6 || len < 200 || inPoly(m, CAMPUS)) continue;
  let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  const dd = Math.abs(m[0] - CX) / 3 + Math.max(0, m[1] - H);
  if (!lab[w.name] || lab[w.name].dd > dd) lab[w.name] = { x: r(m[0]), y: r(m[1]), a: r(ang), dd, text: w.name.toUpperCase() };
}
const ring = roads.filter((w) => /Ngã Tư/.test(w.name)).flatMap((w) => w.pts);
if (ring.length) { const c = centroid(ring); if (dM(c) < R * 0.9) lab.ring = { x: r(c[0]), y: r(c[1]), a: 0, text: 'VÒNG XOAY' }; }
for (const w of water) { const pts = (w.poly || w.line).filter((p) => dM(p) < R * 0.85); if (w.name && pts.length > 2 && !lab['w' + w.name]) { const c = pts[r(pts.length / 2)]; lab['w' + w.name] = { x: r(c[0]), y: r(c[1]), a: 0, text: w.name.toUpperCase(), water: true }; } }
// ---- SVG mặt đất bối cảnh
const HALF = 4400, K = 3, VB = [CX - HALF, CY - HALF, HALF * 2];
const g = [];
g.push('<svg width="' + r(VB[2] / K) + '" height="' + r(VB[2] / K) + '" viewBox="' + VB.join(' ') + ' ' + VB[2] + '" style="position: absolute; left: ' + VB[0] + 'px; top: ' + VB[1] + 'px; transform-origin: 0 0; transform: scale(' + K + ')">');
g.push('<defs><radialGradient id="pkFade" cx="' + CX + '" cy="' + CY + '" r="' + R * SC + '" gradientUnits="userSpaceOnUse"><stop offset="0.45" stop-color="#FFFFFF"></stop><stop offset="1" stop-color="#000000"></stop></radialGradient><mask id="pkMask"><rect x="' + VB[0] + '" y="' + VB[1] + '" width="' + VB[2] + '" height="' + VB[2] + '" fill="url(#pkFade)"></rect></mask></defs><g mask="url(#pkMask)">');
g.push('<rect x="' + VB[0] + '" y="' + VB[1] + '" width="' + VB[2] + '" height="' + VB[2] + '" fill="#E1EFDB"></rect>');
for (const a of areas) g.push('<polygon points="' + a.p + '" fill="' + a.fill + '"' + (a.line ? ' stroke="' + a.line + '" stroke-width="8"' : '') + '></polygon>');
for (const w of water) if (w.poly) g.push('<polygon points="' + pstr(w.poly) + '" fill="#AFD3F2" stroke="#C7E1F7" stroke-width="16" stroke-linejoin="round"></polygon>');
for (const w of water) if (w.line) g.push('<path d="' + dstr(w.line) + '" fill="none" stroke="#AFD3F2" stroke-width="' + r(w.w * SC) + '" stroke-linecap="round" stroke-linejoin="round"></path>');
// lối nối 2 cổng ra Đường D1 (vẽ dưới mặt đường để chỗ nối liền)
const conn = 'M' + LANE[0][0] + ' ' + LANE[0][1] + 'V' + g1Road + 'M' + LANE[3][0] + ' ' + LANE[3][1] + 'V' + g2Road;
g.push('<path d="' + conn + '" fill="none" stroke="#EEF1FB" stroke-width="100"></path>');
for (const w of roads) g.push('<path d="' + dstr(w.pts) + '" fill="none" stroke="#EEF1FB" stroke-width="' + r((WID[w.t] + 4) * SC) + '" stroke-linecap="round" stroke-linejoin="round"></path>');
g.push('<path d="' + conn + '" fill="none" stroke="#CDD5FB" stroke-width="64"></path>');
for (const w of roads) g.push('<path d="' + dstr(w.pts) + '" fill="none" stroke="' + FILL[w.t] + '" stroke-width="' + r(WID[w.t] * SC) + '" stroke-linecap="round" stroke-linejoin="round"></path>');
for (const l of Object.values(lab)) g.push('<text transform="translate(' + l.x + ' ' + l.y + ') rotate(' + l.a + ')" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="' + (l.water ? 40 : 46) + '" font-weight="800" letter-spacing="8" fill="' + (l.water ? '#5B8FC7' : '#6F79B5') + '">' + l.text + '</text>');
g.push('</g></svg>');
const ctx = [];
ctx.push('      <sc-if value="{{showCtx}}" hint-placeholder-val="{{true}}">');
ctx.push('      <div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 0; height: 0; transform: translateZ(-6px); transform-style: preserve-3d; pointer-events: none">');
ctx.push('        ' + g.join(''));
for (const b of blds) {
  const al = (0.95 * b.alpha).toFixed(2);
  b.pts.forEach((a, i) => {
    const q = b.pts[(i + 1) % b.pts.length], len = Math.hypot(q[0] - a[0], q[1] - a[1]); if (len < 4) return;
    ctx.push('        <div style="position: absolute; left: ' + r(a[0]) + 'px; top: ' + r(a[1]) + 'px; width: ' + (r(len) + 1) + 'px; height: ' + b.h + 'px; background: rgba(' + b.pal[i % 2 ? 1 : 2] + ',' + al + '); transform-origin: 0 0; transform: rotateZ(' + (Math.atan2(q[1] - a[1], q[0] - a[0]) * 180 / Math.PI).toFixed(1) + 'deg) rotateX(90deg)"></div>');
  });
  const xs = b.pts.map((p) => p[0]), ys = b.pts.map((p) => p[1]), mx = Math.min(...xs), my = Math.min(...ys), w = r(Math.max(...xs) - mx), l = r(Math.max(...ys) - my);
  ctx.push('        <div style="position: absolute; left: ' + r(mx) + 'px; top: ' + r(my) + 'px; width: ' + w + 'px; height: ' + l + 'px; transform: translateZ(' + b.h + 'px)"><svg width="' + w + '" height="' + l + '" viewBox="0 0 ' + w + ' ' + l + '" style="position: absolute; inset: 0; overflow: visible"><polygon points="' + b.pts.map((p) => r(p[0] - mx) + ',' + r(p[1] - my)).join(' ') + '" fill="rgba(' + b.pal[0] + ',' + al + ')" stroke="rgba(238,242,255,' + al + ')" stroke-width="5" stroke-linejoin="round"></polygon></svg></div>');
  if (b.name && b.alpha > 0.3) ctx.push('        <div style="position: absolute; left: ' + r(b.c[0]) + 'px; top: ' + r(b.c[1]) + 'px; width: 0; height: 0; transform: translateZ(' + (b.h + 20) + 'px) {{bb}}"><div style="position: absolute; left: 0; bottom: 0; transform: translateX(-50%); padding: 5px 11px; border-radius: 999px; background: rgba(238,242,255,.92); color: #4B5583; font-size: 13px; font-weight: 800; white-space: nowrap; box-shadow: 0 6px 14px rgba(31,42,85,.15)">' + b.name + '</div></div>');
}
for (const l of placeLabels) ctx.push('        <div style="position: absolute; left: ' + r(l.c[0]) + 'px; top: ' + r(l.c[1]) + 'px; width: 0; height: 0; transform: translateZ(30px) {{bb}}"><div style="position: absolute; left: 0; bottom: 0; transform: translateX(-50%); padding: 5px 11px; border-radius: 999px; background: rgba(238,242,255,.92); color: #4B5583; font-size: 13px; font-weight: 800; white-space: nowrap; box-shadow: 0 6px 14px rgba(31,42,85,.15)">' + l.name + '</div></div>');
ctx.push('      </div>');
ctx.push('      </sc-if>');
// ---- Lớp bãi xe (luôn hiện)
const lanePath = dstr(LANE);
const lot = [];
lot.push('      <svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" style="position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none">');
lot.push('        <polygon points="' + pstr(CAMPUS) + '" fill="#E4EAF7"></polygon>');
lot.push('        <polygon points="' + pstr(CAMPUS) + '" fill="none" stroke="#A5B4FC" stroke-width="5" stroke-dasharray="22 12"></polygon>');
lot.push('        <path d="' + lanePath + '" fill="none" stroke="#D9DEF8" stroke-width="214" stroke-linejoin="round"></path>');
lot.push('        <path d="' + lanePath + '" fill="none" stroke="#EEF1FB" stroke-width="72" stroke-linejoin="round"></path>');
lot.push('        <path d="' + lanePath + '" fill="none" stroke="#C3CBF3" stroke-width="60" stroke-linejoin="round"></path>');
lot.push('        <path d="' + lanePath + '" fill="none" stroke="#EEF1FB" stroke-width="3" stroke-dasharray="16 12" stroke-linejoin="round"></path>');
for (const [x, y, a] of arrows) lot.push('        <path transform="translate(' + x + ' ' + y + ') rotate(' + a + ')" d="M-9 -11L5 0L-9 11" fill="none" stroke="#8B9AF0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"></path>');
for (const [x, y, a, t] of zoneTxt) lot.push('        <text transform="translate(' + x + ' ' + y + ') rotate(' + a + ')" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="30" font-weight="800" letter-spacing="8" fill="#8B96DE">' + t + '</text>');
const ent = PX(UV(M(10.8416933, 106.8096051)));
lot.push('        <text x="' + r(CX) + '" y="' + r(CY + 40) + '" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="34" font-weight="800" letter-spacing="10" fill="#A3ADDA">KHUÔN VIÊN ĐH FPT HCM</text>');
lot.push('      </svg>');
// cổng: chòi bảo vệ + thanh chắn + biển
function gate(x, y, side, label, bg, ink, col) {
  const bx = x + side * 66 - 15, o = [];
  o.push('      <div style="position: absolute; left: ' + bx + 'px; top: ' + (y - 50) + 'px; width: 30px; height: 30px; transform-style: preserve-3d">' +
    '<div style="position: absolute; left: 0; top: 0; width: 30px; height: 28px; background: #C7D2FE; transform-origin: top; transform: rotateX(90deg)"></div>' +
    '<div style="position: absolute; left: 0; top: 30px; width: 30px; height: 28px; background: #C7D2FE; transform-origin: top; transform: rotateX(90deg)"></div>' +
    '<div style="position: absolute; left: 0; top: 0; width: 28px; height: 30px; background: #A5B4FC; transform-origin: left; transform: rotateY(-90deg)"></div>' +
    '<div style="position: absolute; left: 30px; top: 0; width: 28px; height: 30px; background: #A5B4FC; transform-origin: left; transform: rotateY(-90deg)"></div>' +
    '<div style="position: absolute; inset: -3px; border-radius: 4px; background: ' + col + '; transform: translateZ(28px)"></div></div>');
  o.push('      <div style="position: absolute; left: ' + (x - 32) + 'px; top: ' + (y - 22) + 'px; width: 64px; height: 5px; border-radius: 3px; background: repeating-linear-gradient(90deg,#F43F5E 0 8px,#FFF1F2 8px 16px); transform: translateZ(9px)"></div>');
  o.push('      <div style="position: absolute; left: ' + (bx + 15) + 'px; top: ' + (y - 35) + 'px; width: 0; height: 0; transform-style: preserve-3d; pointer-events: none"><div style="position: absolute; left: -1px; top: 0; width: 3px; height: 54px; background: ' + col + '; transform-origin: top; transform: rotateX(90deg)"></div><div style="position: absolute; left: 0; top: 0; transform: translateZ(54px) {{bb}}"><div style="position: absolute; left: 0; bottom: 0; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; padding: 5px 12px 5px 6px; border-radius: 999px; background: ' + bg + '; color: ' + ink + '; font-size: 13px; font-weight: 800; white-space: nowrap; box-shadow: 0 8px 20px rgba(31,42,85,.22)"><span style="width: 22px; height: 22px; border-radius: 50%; background: ' + col + '; color: #FFF7ED; display: grid; place-items: center; font-size: 12px">' + (label.includes('Vào') ? '↑' : '↓') + '</span>' + label + '</div></div></div>');
  return o.join('\n');
}
lot.push(gate(LANE[0][0], LANE[0][1], 1, 'Cổng 1 · Vào', '#FF6B4A', '#FFF7ED', '#C2410C'));
lot.push(gate(LANE[3][0], LANE[3][1], -1, 'Cổng 2 · Ra', '#EEF2FF', '#1F2A55', '#6366F1'));
lot.push('      <div style="position: absolute; left: ' + r(ent[0]) + 'px; top: ' + r(ent[1]) + 'px; width: 0; height: 0; transform-style: preserve-3d; pointer-events: none"><div style="position: absolute; left: -8px; top: -8px; width: 16px; height: 16px; border-radius: 50%; background: #8B5CF6; box-shadow: 0 0 0 6px rgba(139,92,246,.25)"></div><div style="position: absolute; left: -1px; top: 0; width: 3px; height: 50px; background: #8B5CF6; transform-origin: top; transform: rotateX(90deg)"></div><div style="position: absolute; left: 0; top: 0; transform: translateZ(50px) {{bb}}"><div style="position: absolute; left: 0; bottom: 0; transform: translateX(-50%); padding: 5px 12px; border-radius: 999px; background: #EDE9FE; color: #4C1D95; font-size: 12.5px; font-weight: 800; white-space: nowrap; box-shadow: 0 8px 20px rgba(31,42,85,.18)">Sảnh chính ĐH FPT</div></div></div>');
const GEO = { W, H, LANE, SLOTS, defSel, north: r1(nb), g1: [LANE[0][0], g1Road], turnDir };
fs.writeFileSync(outDir + '/geo3.json', JSON.stringify(GEO));
fs.writeFileSync(outDir + '/ctx3.html', ctx.join('\n') + '\n');
fs.writeFileSync(outDir + '/lot3.html', lot.join('\n') + '\n');
console.log({ outside, turnDir, slots: SLOTS.length, perZone: ZONES.map((z) => SLOTS.filter((s) => s[3][0] === z).length), defSel, sel: SLOTS[defSel], north: r1(nb), g1Road, g2Road, LANE, labels: Object.values(lab).map((l) => l.text), blds: blds.length, ctxBytes: ctx.join('').length, ent: ent.map(r) });
