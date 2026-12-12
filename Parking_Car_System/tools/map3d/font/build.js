// Gộp 2 bộ con Plus Jakarta Sans 800 (latin + vietnamese) của @fontsource thành một file woff duy nhất
// cho chữ trên nền 3D (troika-three-text chỉ nhận một URL font và chưa đọc được woff2).
//
// Cần gói fonteditor-core + pako (không cài vào dự án, chỉ dùng khi tạo lại font):
//   cd <thư mục tạm> && npm i fonteditor-core pako
//   NODE_PATH=<thư mục tạm>/node_modules node tools/map3d/font/build.js
// Đầu ra: parking-frontend/src/map3d/assets/PlusJakartaSans-800-vi.woff
const fs = require('fs');
const path = require('path');
const { Font } = require('fonteditor-core');
const pako = require('pako');
const c2s = require('fonteditor-core/lib/ttf/util/compound2simpleglyf').default;

const root = path.resolve(__dirname, '../../../parking-frontend');
const dir = path.join(root, 'node_modules/@fontsource/plus-jakarta-sans/files');
const out = path.join(root, 'src/map3d/assets/PlusJakartaSans-800-vi.woff');
const inflate = (d) => pako.inflate(Uint8Array.from(d));
const read = (f) => Font.create(fs.readFileSync(path.join(dir, f)), { type: 'woff', inflate });

const base = read('plus-jakarta-sans-latin-800-normal.woff');
const viet = read('plus-jakarta-sans-vietnamese-800-normal.woff');

// Glyph ghép (dấu chồng lên chữ gốc) → glyph đơn, vì merge chỉ nhận glyph có đường viền riêng.
const vt = viet.get();
vt.glyf.forEach((g, i) => { if (g.compound) c2s(i, vt, true); });
// Bỏ mã ký tự đã có ở bộ latin để không trùng.
const have = new Set(Object.keys(base.get().cmap).map(Number));
for (const g of vt.glyf) if (g.unicode) g.unicode = g.unicode.filter((u) => !have.has(u));
base.merge(viet, { scale: 1 });

const buf = base.write({ type: 'woff', deflate: (d) => pako.deflate(Uint8Array.from(d)), hinting: true });
fs.writeFileSync(out, buf);
console.log(`${path.relative(process.cwd(), out)}: ${base.get().glyf.length} glyph, ${buf.length} byte`);
