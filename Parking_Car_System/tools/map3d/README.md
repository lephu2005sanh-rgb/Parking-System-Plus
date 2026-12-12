# map3d – dữ liệu bản đồ 3 cấp (FRS-30) và bãi FPT HCM (FRS-20)

Script sinh dữ liệu cho bản đồ **Toàn quốc → TP.HCM → Bãi**. Chạy bằng Node, không cần cài thêm gói nào.

```bash
node tools/map3d/country/build.js   # out/country.html + out/provinces.json  (34 tỉnh/thành, 1 px = 600 m)
node tools/map3d/city/build.js      # out/map.html + out/lots.json           (TP.HCM, 1 px = 7,5 m)
node tools/map3d/lot/build.js       # out/geo3.json + out/lot3.html + out/ctx3.html (bãi FPT, 1 px = 0,1 m)
```

| Thư mục | Nguồn | Ghi chú |
|---|---|---|
| `country/src/adm1.geojson` | geoBoundaries VNM ADM1 (bản đơn giản hóa, 63 tỉnh cũ) | `build.js` gộp thành 34 tỉnh/thành theo danh sách sáp nhập 2025. Chỉ để minh họa; bản thật dùng ranh giới chính thức. |
| `city/src/big/*.json` | OpenStreetMap (Overpass): đường chính, sông, kênh | © OpenStreetMap contributors, ODbL. |
| `lot/src/*.json`, `near.jsonl` | OSM quanh FPT HCM + Microsoft Building Footprints | Dựng bãi chữ ∩, ô chéo 60°, Cổng 1 vào / Cổng 2 ra (BR-27, BR-28). |
| `mockup/*.dc.html` | Mockup đã duyệt (Web, App) | Bản tham chiếu giao diện. Code thật phải khớp với mockup này. |

`out/` là thư mục đầu ra, đã nằm trong `.gitignore`. Sau khi build lại, chạy `node tools/map3d/export.js` để chép sang `parking-frontend/src/map3d/data/`.

**Font chữ trên nền 3D:** `font/build.js` gộp bộ con latin + vietnamese của Plus Jakarta Sans 800 thành
`parking-frontend/src/map3d/assets/PlusJakartaSans-800-vi.woff` (troika chỉ nhận một file font, chưa đọc woff2).
Script này cần `fonteditor-core` và `pako` (cài ở thư mục tạm, xem đầu file); file font đã có sẵn trong repo.
