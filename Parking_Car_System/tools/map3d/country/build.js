// node build.js <vnmapDir>  -> country.html (bản đồ 34 tỉnh/thành sau sắp xếp 2025, minh họa) + provinces.json
const fs = require('fs');
const path = require('path');
const dir = process.argv[2] || path.join(__dirname, 'src');
const outDir = process.argv[3] || path.join(__dirname, '..', 'out');
fs.mkdirSync(outDir, { recursive: true });
const G = JSON.parse(fs.readFileSync(dir + '/adm1.geojson', 'utf8'));
const r = Math.round;
// ---- khung & phép chiếu: 1 px = 600 m
const MPP = 600, LAT_C = 16, kx = 111320 * Math.cos(LAT_C * Math.PI / 180), ky = 111320;
const LON0 = 101.2, LAT0 = 23.9, LON1 = 115.6, LAT1 = 7.9;
const W = r((LON1 - LON0) * kx / MPP), H = r((LAT0 - LAT1) * ky / MPP);
const P = (lat, lon) => [(lon - LON0) * kx / MPP, (LAT0 - lat) * ky / MPP];
// ---- 34 đơn vị hành chính cấp tỉnh từ 01/7/2025 (63 tỉnh cũ -> nhóm mới)
const GROUPS = {
  'Hà Nội': ['Hà Nội'], 'Huế': ['Thừa Thiên Huế'], 'Lai Châu': ['Lai Châu'], 'Điện Biên': ['Điện Biên'], 'Sơn La': ['Sơn La'],
  'Lạng Sơn': ['Lạng Sơn'], 'Quảng Ninh': ['Quảng Ninh'], 'Thanh Hóa': ['Thanh Hóa'], 'Nghệ An': ['Nghệ An'], 'Hà Tĩnh': ['Hà Tĩnh'], 'Cao Bằng': ['Cao Bằng'],
  'Tuyên Quang': ['Tuyên Quang', 'Hà Giang'], 'Lào Cai': ['Lào Cai', 'Yên Bái'], 'Thái Nguyên': ['Thái Nguyên', 'Bắc Kạn'],
  'Phú Thọ': ['Phú Thọ', 'Vĩnh Phúc', 'Hòa Bình'], 'Bắc Ninh': ['Bắc Ninh', 'Bắc Giang'], 'Hưng Yên': ['Hưng Yên', 'Thái Bình'],
  'Hải Phòng': ['Hải Phòng', 'Hải Dương'], 'Ninh Bình': ['Ninh Bình', 'Hà Nam', 'Nam Định'], 'Quảng Trị': ['Quảng Trị', 'Quảng Bình'],
  'Đà Nẵng': ['Đà Nẵng', 'Quảng Nam'], 'Quảng Ngãi': ['Quảng Ngãi', 'Kon Tum'], 'Gia Lai': ['Gia Lai', 'Bình Định'],
  'Khánh Hòa': ['Khánh Hòa', 'Ninh Thuận'], 'Lâm Đồng': ['Lâm Đồng', 'Đắk Nông', 'Bình Thuận'], 'Đắk Lắk': ['Đắk Lắk', 'Phú Yên'],
  'TP. Hồ Chí Minh': ['Ho Chi Minh', 'Bình Dương', 'Bà Rịa–Vũng Tàu', 'Côn Đảo'], 'Đồng Nai': ['Đồng Nai', 'Bình Phước'],
  'Tây Ninh': ['Tây Ninh', 'Long An'], 'Cần Thơ': ['Cần Thơ', 'Sóc Trăng', 'Hậu Giang'], 'Vĩnh Long': ['Vĩnh Long', 'Bến Tre', 'Trà Vinh'],
  'Đồng Tháp': ['Đồng Tháp', 'Tiền Giang'], 'Cà Mau': ['Cà Mau', 'Bạc Liêu'], 'An Giang': ['An Giang', 'Kiên Giang']
};
// trung tâm hành chính (vị trí ghim, xấp xỉ) + vùng
const SEAT = {
  'Hà Nội': [21.028, 105.854, 'B'], 'Huế': [16.463, 107.590, 'T'], 'Lai Châu': [22.396, 103.458, 'B'], 'Điện Biên': [21.386, 103.023, 'B'], 'Sơn La': [21.327, 103.914, 'B'],
  'Lạng Sơn': [21.853, 106.761, 'B'], 'Quảng Ninh': [20.951, 107.080, 'B'], 'Thanh Hóa': [19.807, 105.776, 'T'], 'Nghệ An': [18.679, 105.681, 'T'], 'Hà Tĩnh': [18.343, 105.906, 'T'],
  'Cao Bằng': [22.666, 106.258, 'B'], 'Tuyên Quang': [21.823, 105.214, 'B'], 'Lào Cai': [21.722, 104.911, 'B'], 'Thái Nguyên': [21.594, 105.848, 'B'], 'Phú Thọ': [21.322, 105.402, 'B'],
  'Bắc Ninh': [21.273, 106.195, 'B'], 'Hưng Yên': [20.646, 106.051, 'B'], 'Hải Phòng': [20.845, 106.688, 'B'], 'Ninh Bình': [20.251, 105.975, 'B'], 'Quảng Trị': [17.468, 106.622, 'T'],
  'Đà Nẵng': [16.054, 108.202, 'T'], 'Quảng Ngãi': [15.120, 108.792, 'T'], 'Gia Lai': [13.776, 109.224, 'T'], 'Khánh Hòa': [12.238, 109.197, 'T'], 'Lâm Đồng': [11.940, 108.458, 'T'],
  'Đắk Lắk': [12.667, 108.038, 'T'], 'TP. Hồ Chí Minh': [10.776, 106.700, 'N'], 'Đồng Nai': [10.957, 106.843, 'N'], 'Tây Ninh': [10.535, 106.413, 'N'], 'Cần Thơ': [10.045, 105.747, 'N'],
  'Vĩnh Long': [10.254, 105.972, 'N'], 'Đồng Tháp': [10.360, 106.360, 'N'], 'Cà Mau': [9.177, 105.150, 'N'], 'An Giang': [10.012, 105.081, 'N']
};
const nameToGroup = {};
for (const [g, list] of Object.entries(GROUPS)) for (const n of list) nameToGroup[n] = g;
// ---- hình học
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let idx = -1, max = 0;
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (d > max) { max = d; idx = i; } }
  if (max <= tol) return [a, b];
  return dp(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dp(pts.slice(idx), tol));
}
const area = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
const groups = {};
for (const f of G.features) {
  const raw = f.properties.shapeName.trim();
  const g = nameToGroup[raw];
  if (!g) throw new Error('chưa map: ' + raw);
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  (groups[g] = groups[g] || { name: g, rings: [] });
  for (const poly of polys) {
    const ring = poly[0].map(([lon, lat]) => P(lat, lon));
    const a = Math.abs(area(ring));
    if (a < 40) { groups[g].dots = (groups[g].dots || []).concat([ring[0]]); continue; } // đảo rất nhỏ -> chấm
    // vòng kín: chia đôi rồi đơn giản hóa từng nửa (đầu = cuối làm Douglas-Peucker suy biến)
    const h = Math.floor(ring.length / 2);
    let s = dp(ring.slice(0, h + 1), 2.2).slice(0, -1).concat(dp(ring.slice(h), 2.2)).map((p) => [r(p[0]), r(p[1])]);
    if (s.length >= 4) groups[g].rings.push(s);
  }
}
// ---- tô màu xen kẽ để 2 tỉnh kề nhau khác màu (greedy theo đỉnh gần nhau)
const PAL = ['#DDE4FF', '#FFE4D6', '#D7F5E3', '#EDE9FE', '#FEF3C7', '#DCEFFB'];
const PAL_LINE = ['#B9C6F7', '#F6C9B2', '#AEE3C3', '#CFC4F7', '#F6DE95', '#B3D8F2'];
const names = Object.keys(groups);
const vert = names.map((g) => { const s = new Set(); for (const ring of groups[g].rings) for (const p of ring) s.add(r(p[0] / 3) + ',' + r(p[1] / 3)); return s; });
const adj = names.map(() => new Set());
for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { let c = 0; for (const k of vert[i]) { if (vert[j].has(k)) { c++; if (c > 1) break; } } if (c > 1) { adj[i].add(j); adj[j].add(i); } }
const order = names.map((_, i) => i).sort((a, b) => adj[b].size - adj[a].size);
const color = new Array(names.length).fill(-1);
for (const i of order) { const used = new Set([...adj[i]].map((j) => color[j])); let c = 0; while (used.has(c)) c++; color[i] = c % PAL.length; }
// ---- SVG
const CX = W / 2, CY = H / 2, M = 400;
const ringD = (ring) => 'M' + ring.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z';
const out = [];
out.push('<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" style="position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none">');
out.push('<defs><radialGradient id="pkVnFade" cx="' + CX + '" cy="' + CY + '" r="' + CX + '" gradientUnits="userSpaceOnUse" gradientTransform="translate(' + CX + ' ' + CY + ') scale(1 ' + (H / W).toFixed(4) + ') translate(-' + CX + ' -' + CY + ')"><stop offset="0.62" stop-color="#FFFFFF"></stop><stop offset="0.82" stop-color="#8A8A8A"></stop><stop offset="0.97" stop-color="#000000"></stop></radialGradient><mask id="pkVnMask"><rect x="-' + M + '" y="-' + M + '" width="' + (W + 2 * M) + '" height="' + (H + 2 * M) + '" fill="url(#pkVnFade)"></rect></mask></defs>');
out.push('<g mask="url(#pkVnMask)"><rect x="-' + M + '" y="-' + M + '" width="' + (W + 2 * M) + '" height="' + (H + 2 * M) + '" fill="#E3EAF8"></rect></g>');
// viền quốc gia (nét dày dưới cùng)
// hình mỗi tỉnh khai báo 1 lần trong <defs>, dùng lại 2 lượt (viền quốc gia + tô tỉnh) để file nhẹ
out.push('<defs>' + names.map((g, i) => '<path id="pkPv' + i + '" d="' + groups[g].rings.map(ringD).join('') + '"></path>').join('') + '</defs>');
out.push('<g fill="#C7D2FE" stroke="#C7D2FE" stroke-width="9" stroke-linejoin="round">' + names.map((g, i) => '<use href="#pkPv' + i + '"></use>').join('') + '</g>');
// từng tỉnh: tô + nét cùng màu (che đường ranh cũ bên trong tỉnh mới); ranh giữa 2 tỉnh mới hiện bằng khác màu
out.push('<g stroke-width="2.4" stroke-linejoin="round">' + names.map((g, i) => '<use href="#pkPv' + i + '" fill="' + PAL[color[i]] + '" stroke="' + PAL[color[i]] + '"></use>').join('') + '</g>');
// đảo nhỏ
names.forEach((g, i) => { for (const p of groups[g].dots || []) out.push('<circle cx="' + r(p[0]) + '" cy="' + r(p[1]) + '" r="3" fill="' + PAL_LINE[color[i]] + '"></circle>'); });
// nhãn biển, quần đảo, nước láng giềng (định hướng)
const LBL = [['BIỂN ĐÔNG', 14.2, 111.6, 46, '#7FA6D6', 14], ['QĐ. HOÀNG SA', 16.95, 112.0, 26, '#6E86C2', 6], ['(TP. Đà Nẵng)', 16.55, 112.0, 22, '#8C9CCB', 2], ['QĐ. TRƯỜNG SA', 10.2, 114.0, 26, '#6E86C2', 6], ['(Khánh Hòa)', 9.8, 114.0, 22, '#8C9CCB', 2], ['VỊNH BẮC BỘ', 20.0, 107.9, 28, '#7FA6D6', 8], ['VỊNH THÁI LAN', 9.6, 103.3, 28, '#7FA6D6', 8], ['LÀO', 18.4, 103.6, 34, '#A6AED4', 12], ['CAMPUCHIA', 12.6, 104.9, 34, '#A6AED4', 12], ['TRUNG QUỐC', 23.3, 106.0, 34, '#A6AED4', 12]];
for (const [t, la, lo, fs, col, ls] of LBL) { const p = P(la, lo).map(r); out.push('<text x="' + p[0] + '" y="' + p[1] + '" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="' + fs + '" font-weight="800" letter-spacing="' + ls + '" fill="' + col + '">' + t + '</text>'); }
// tên tỉnh (nhỏ, ở tâm vùng lớn nhất của tỉnh)
names.forEach((g) => {
  const big = groups[g].rings.slice().sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
  let cx = 0, cy = 0, A = 0; for (let i = 0; i < big.length; i++) { const p = big[i], q = big[(i + 1) % big.length], c = p[0] * q[1] - q[0] * p[1]; A += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; }
  groups[g].lc = [cx / (3 * A), cy / (3 * A)];
  const big2 = Math.abs(A / 2) > 15000;
  out.push('<text x="' + r(groups[g].lc[0]) + '" y="' + r(groups[g].lc[1]) + '" text-anchor="middle" dominant-baseline="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="' + (big2 ? 30 : 22) + '" font-weight="800" fill="#7782BD">' + g + '</text>');
});
out.push('</svg>');
const html = '      ' + out.join('');
// tỉnh + bãi mock (1 bãi/tỉnh; TP.HCM là cụm 4 bãi thật đã có bản đồ chi tiết)
let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const PROV = names.map((g, i) => {
  const s = SEAT[g]; const p = P(s[0], s[1]);
  const total = [60, 80, 100, 120, 150][Math.floor(rnd() * 5)], free = Math.round(total * (0.05 + rnd() * 0.6));
  return { name: g, region: s[2], x: r(p[0]), y: r(p[1]), lx: r(groups[g].lc[0]), ly: r(groups[g].lc[1]), color: PAL[color[i]], line: PAL_LINE[color[i]], free, total, city: g === 'TP. Hồ Chí Minh' };
}).sort((a, b) => ({ B: 0, T: 1, N: 2 }[a.region] - { B: 0, T: 1, N: 2 }[b.region]) || b.y - a.y < 0 ? -1 : 1);
const ord = { B: 0, T: 1, N: 2 };
PROV.sort((a, b) => ord[a.region] - ord[b.region] || a.y - b.y);
fs.writeFileSync(outDir + '/country.html', html + '\n');
fs.writeFileSync(outDir + '/provinces.json', JSON.stringify({ W, H, PROV }));
console.log({ W, H, bytes: html.length, groups: names.length, colors: Math.max(...color) + 1, dots: names.reduce((a, g) => a + (groups[g].dots || []).length, 0), hcm: PROV.find((p) => p.city) });
