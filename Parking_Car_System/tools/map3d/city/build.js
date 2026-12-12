// node build.js <dir>  -> map.html (nền bản đồ TP.HCM minh họa) + lots.json (vị trí bãi theo seed DB)
const fs = require('fs');
const path = require('path');
const dir = process.argv[2] || path.join(__dirname, 'src');
const outDir = process.argv[3] || path.join(__dirname, '..', 'out');
fs.mkdirSync(outDir, { recursive: true });
const J = (f) => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8')).elements;
const MPP = 7.5; // 1 px = 7,5 m
const kx = 111320 * Math.cos(10.8 * Math.PI / 180), ky = 111320;
// khung 36 × 22,5 km, tâm đặt giữa 4 bãi -> bãi nằm vùng rõ, phần mờ chỉ ở rìa
const W = 4800, H = 3000, CLON = 106.738, CLAT = 10.807;
const LON0 = CLON - (W / 2) * MPP / kx, LAT0 = CLAT + (H / 2) * MPP / ky;
const P = (lat, lon) => [(lon - LON0) * kx / MPP, (LAT0 - lat) * ky / MPP];
const r = Math.round;
// Douglas-Peucker
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let idx = -1, max = 0;
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [a, b];
  return dp(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dp(pts.slice(idx), tol));
}
const M = 300; // lề ngoài khung được phép
const inside = (p) => p[0] > -M && p[0] < W + M && p[1] > -M && p[1] < H + M;
const toD = (lines) => lines.map((l) => 'M' + l.map((p) => r(p[0]) + ' ' + r(p[1])).join('L')).join('');
// nối các way chung đầu mút thành polyline dài (OSM chia đường thành nhiều đoạn ngắn)
function chain(els) {
  const segs = els.filter((e) => e.geometry && e.geometry.length > 1).map((e) => e.geometry.map((g) => P(g.lat, g.lon)));
  const key = (p) => r(p[0] * 4) + ',' + r(p[1] * 4);
  const ends = new Map();
  const add = (k, i) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); };
  segs.forEach((l, i) => { add(key(l[0]), i); add(key(l[l.length - 1]), i); });
  const used = new Array(segs.length).fill(false), out = [];
  const take = (k, self) => { const c = (ends.get(k) || []).find((j) => !used[j] && j !== self); return c === undefined ? -1 : c; };
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let line = segs[i].slice();
    for (let dir = 0; dir < 2; dir++) {
      for (;;) {
        const k = key(line[line.length - 1]), j = take(k, -1);
        if (j < 0) break;
        used[j] = true;
        let n = segs[j];
        if (key(n[0]) !== k) n = n.slice().reverse();
        line = line.concat(n.slice(1));
      }
      line.reverse();
    }
    out.push(line);
  }
  return out;
}
function lines(els, tol, minLen = 0) {
  const out = [];
  for (const raw of chain(els)) {
    let pts = raw;
    if (!pts.some(inside)) continue;
    pts = dp(pts, tol);
    // bỏ điểm trùng sau khi làm tròn
    const q = [];
    for (const p of pts) { const t = [r(p[0]), r(p[1])]; if (!q.length || q[q.length - 1][0] !== t[0] || q[q.length - 1][1] !== t[1]) q.push(t); }
    let len = 0; for (let i = 1; i < q.length; i++) len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    if (q.length > 1 && len >= minLen) out.push(q);
  }
  return out;
}
// gộp các mảnh tải về (big/*.json), bỏ way trùng id
const load = (prefix) => { const seen = new Set(), out = []; for (const f of fs.readdirSync(dir + '/big').filter((f) => f.startsWith(prefix))) { let j; try { j = JSON.parse(fs.readFileSync(dir + '/big/' + f, 'utf8')); } catch (e) { continue; } for (const e of j.elements) if (!seen.has(e.id)) { seen.add(e.id); out.push(e); } } return out; };
const major = load('major_'), primary = load('primary_'), river = load('river_');
const mw = lines(major.filter((e) => /motorway/.test(e.tags.highway)), 6, 10);
const tr = lines(major.filter((e) => /trunk/.test(e.tags.highway)), 6, 10);
const pr = lines(primary, 7, 10);
const bigRiver = lines(river.filter((e) => /^Sông /.test(e.tags.name || '')), 3);
const canal = lines(river.filter((e) => /^(Kênh|Kinh) /.test(e.tags.name || '')), 3);
const creek = lines(river.filter((e) => !/^(Sông|Kênh|Kinh) /.test(e.tags.name || '')), 8, 80);
// nhãn quận (minh họa)
const DIST = [['QUẬN 1', 10.7745, 106.6990], ['QUẬN 3', 10.7835, 106.6830], ['PHÚ NHUẬN', 10.7990, 106.6800], ['BÌNH THẠNH', 10.8120, 106.7090], ['TÂN BÌNH', 10.7990, 106.6520], ['GÒ VẤP', 10.8390, 106.6640], ['TP. THỦ ĐỨC', 10.8270, 106.7650], ['THỦ THIÊM', 10.7730, 106.7270], ['QUẬN 4', 10.7580, 106.7040], ['KHU CÔNG NGHỆ CAO', 10.8530, 106.7900]];
const CX = W / 2, CY = H / 2;
const svg = [];
svg.push('<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" style="position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none">');
// mờ dần hình elip ôm khung bản đồ: về 0 trước khi chạm mép -> không thấy đường biên, nét đường bị cắt hay góc nền
svg.push('<defs><radialGradient id="pkCityFade" cx="' + CX + '" cy="' + CY + '" r="' + CX + '" gradientUnits="userSpaceOnUse" gradientTransform="translate(' + CX + ' ' + CY + ') scale(1 ' + (H / W) + ') translate(-' + CX + ' -' + CY + ')"><stop offset="0.5" stop-color="#FFFFFF"></stop><stop offset="0.72" stop-color="#9A9A9A"></stop><stop offset="0.86" stop-color="#2A2A2A"></stop><stop offset="0.94" stop-color="#000000"></stop></radialGradient><mask id="pkCityMask"><rect x="-' + M + '" y="-' + M + '" width="' + (W + 2 * M) + '" height="' + (H + 2 * M) + '" fill="url(#pkCityFade)"></rect></mask></defs>');
svg.push('<g mask="url(#pkCityMask)">');
svg.push('<rect x="-' + M + '" y="-' + M + '" width="' + (W + 2 * M) + '" height="' + (H + 2 * M) + '" fill="#E7ECF8"></rect>');
svg.push('<path d="' + toD(creek) + '" fill="none" stroke="#C4DDF4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(canal) + '" fill="none" stroke="#B5D5F2" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(bigRiver) + '" fill="none" stroke="#C7E1F7" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(bigRiver) + '" fill="none" stroke="#AFD3F2" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(pr) + '" fill="none" stroke="#F5F7FE" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(tr.concat(mw)) + '" fill="none" stroke="#F5F7FE" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(pr) + '" fill="none" stroke="#CDD3EE" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(tr) + '" fill="none" stroke="#B9C1E6" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path>');
svg.push('<path d="' + toD(mw) + '" fill="none" stroke="#A6B0DE" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"></path>');
for (const [t, la, lo] of DIST) { const p = P(la, lo); svg.push('<text x="' + r(p[0]) + '" y="' + r(p[1]) + '" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="34" font-weight="800" letter-spacing="10" fill="#A3ADD6">' + t + '</text>'); }
const sg = true;
{ const q = P(10.790, 106.721).map(r); svg.push('<text x="' + q[0] + '" y="' + q[1] + '" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="24" font-weight="800" letter-spacing="6" fill="#6E9BCB" transform="rotate(-38 ' + q[0] + ' ' + q[1] + ')">SÔNG SÀI GÒN</text>'); }
svg.push('</g></svg>');
// bãi đang hoạt động (is_active = 1) trong parking_db_schema.sql
const LOTS = [
  { id: 2, name: 'Bãi xe FPT HCM', lat: 10.8413, lon: 106.8098 },
  { id: 4, name: 'Bãi xe Bến Bạch Đằng', lat: 10.7729, lon: 106.7053 },
  { id: 6, name: 'Bãi xe Lê Văn Tám', lat: 10.7873, lon: 106.7001 },
  { id: 8, name: 'Bãi xe Tân Sơn Nhất', lat: 10.8128, lon: 106.6668 }
].map((l) => { const p = P(l.lat, l.lon); return Object.assign(l, { x: r(p[0]), y: r(p[1]) }); });
const html = '      ' + svg.join('');
fs.writeFileSync(outDir + '/map.html', html + '\n');
fs.writeFileSync(outDir + '/lots.json', JSON.stringify({ W, H, LOTS }));
console.log({ bytes: html.length, mw: mw.length, tr: tr.length, pr: pr.length, river: bigRiver.length, canal: canal.length, creek: creek.length, sg: !!sg, LOTS: LOTS.map((l) => [l.name, l.x, l.y, +Math.hypot((l.x - CX) / CX, (l.y - CY) / CY).toFixed(2)]) });
