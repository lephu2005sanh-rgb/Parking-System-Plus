// Chép dữ liệu bản đồ đã sinh (out/) sang frontend: parking-frontend/src/map3d/data/.
// Chạy sau khi build lại: node tools/map3d/export.js
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, 'out');
const dest = path.join(__dirname, '..', '..', 'parking-frontend', 'src', 'map3d', 'data');
fs.mkdirSync(dest, { recursive: true });

const files = [
  ['country.html', 'country.svg'],      // cấp Toàn quốc: 34 tỉnh/thành (1 px = 600 m)
  ['provinces.json', 'provinces.json'],
  ['map.html', 'city-hcm.svg'],         // cấp TP.HCM (1 px = 7,5 m)
  ['lots.json', 'city-hcm.json'],
  ['geo3.json', 'fpt-lot.json'],        // cấp Bãi: FPT HCM (1 px = 0,1 m)
  ['lot3.html', 'fpt-lot.svg'],
  ['ctx3.html', 'fpt-context.html'],
];

for (const [from, to] of files) {
  let body = fs.readFileSync(path.join(out, from), 'utf8');
  if (to.endsWith('.svg') || to.endsWith('.html')) body = body.trim() + '\n';
  fs.writeFileSync(path.join(dest, to), body);
  console.log(to.padEnd(18), (body.length / 1024).toFixed(1) + ' KB');
}
