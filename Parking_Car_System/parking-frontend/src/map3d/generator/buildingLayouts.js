// Bố cục 3D cho 3 bãi seed chưa có mô hình 3D: Bến Bạch Đằng, Lê Văn Tám, Tân Sơn Nhất.
//
// Dữ liệu khớp với DataInitializer (STANDARD_LAYOUT): 2 tầng × 6 khu (T{n}-A..F) × 6 ô, mã ô
// "T1-A-01" … "T2-F-06". Cách xếp khu bám sơ đồ 2D trong config/buildingFloorPlans.js (Bạch Đằng 1 dãy
// 6 khu dọc mặt tiền; Lê Văn Tám, Tân Sơn Nhất 2 dãy 3 khu hai bên lối đi chính).
// Kích thước (m) là ƯỚC LƯỢNG theo ô chuẩn 2,5 × 5 m, làn 6 m – không đo từ bãi thật.
//
// Kết quả mỗi tầng cùng dạng với generateLot() để dùng chung bộ vẽ 3D.

const STALL_W = 2.5;
const STALL_L = 5;
const AISLE = 6;
const END_LANE = 6;
const ZONE_GAP = 2; // khoảng trống giữa hai khu liền nhau (cột, lối bộ)
const MARGIN = 1.5; // từ mép dãy ô tới tường

export const FLOOR_HEIGHT = 3.6;
export const ZONE_SUFFIXES = ['A', 'B', 'C', 'D', 'E', 'F'];
export const SLOTS_PER_ZONE = 6;
export const FLOOR_COUNT = 2;

const round = (v) => Math.round(v * 1000) / 1000;

/**
 * Xếp các khu thành dãy dọc một làn.
 * rows: [{ side: 1 | -1, zones: ['A','B','C'] }] – side 1 = dãy phía trên làn (xa đường), −1 = phía dưới.
 */
function layoutFloor({ floor, rows, oneWay, gates, outlineFn }) {
  const perRow = Math.max(...rows.map((r) => r.zones.length));
  const zoneLen = SLOTS_PER_ZONE * STALL_W;
  const length = END_LANE * 2 + perRow * zoneLen + (perRow - 1) * ZONE_GAP;
  const hasBelow = rows.some((r) => r.side === -1);
  const yAisle0 = MARGIN + (hasBelow ? STALL_L : 0);
  const yAisle1 = yAisle0 + AISLE;
  const depth = yAisle1 + STALL_L + MARGIN;

  const slots = [];
  const zones = [];
  for (const row of rows) {
    const edgeY = row.side === 1 ? yAisle1 : yAisle0;
    row.zones.forEach((suffix, zi) => {
      const zone = `T${floor}-${suffix}`;
      const zx0 = END_LANE + zi * (zoneLen + ZONE_GAP);
      for (let k = 0; k < SLOTS_PER_ZONE; k++) {
        slots.push({
          x: round(zx0 + (k + 0.5) * STALL_W),
          y: round(edgeY + row.side * (STALL_L / 2)),
          heading: row.side * (Math.PI / 2),
          w: STALL_W,
          l: STALL_L,
          zone,
          code: `${zone}-${String(k + 1).padStart(2, '0')}`,
        });
      }
      zones.push({
        zone,
        count: SLOTS_PER_ZONE,
        // nhãn khu nằm trên làn, sát mép khối ô
        label: { x: zx0 + zoneLen / 2, y: edgeY - row.side * 1.3 },
      });
    });
  }

  const outline = outlineFn ? outlineFn(length, depth) : [[0, 0], [length, 0], [length, depth], [0, depth]];
  return {
    floor,
    outline,
    size: { length, depth },
    oneWay,
    aisles: [{ zone: `T${floor}`, x0: END_LANE, x1: length - END_LANE, y0: yAisle0, y1: yAisle1, dir: oneWay ? 1 : 0 }],
    endLanes: [
      { x0: 0, x1: END_LANE, y0: 0, y1: depth, dir: 0 },
      { x0: length - END_LANE, x1: length, y0: 0, y1: depth, dir: 0 },
    ],
    slots,
    zones,
    gates: gates(length, depth, yAisle0, yAisle1),
    stats: { total: slots.length, zones: zones.length, area: round(length * depth), areaPerSlot: round((length * depth) / slots.length) },
  };
}

/** Ranh tường cong một cạnh (xấp xỉ bằng đoạn thẳng) – cho biên cong giống sơ đồ 2D. */
function bulge(length, depth, { left = 0, front = 0 }) {
  const pts = [];
  const n = 8;
  // cạnh dưới (giáp đường) – võng ra ngoài `front` m ở giữa
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([round(t * length), round(-front * Math.sin(Math.PI * t))]);
  }
  pts.push([length, depth]);
  // cạnh trái – phình ra ngoài `left` m ở giữa
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([round(-left * Math.sin(Math.PI * (1 - t))), round(depth * (1 - t))]);
  }
  pts.pop(); // điểm (0,0) đã có ở đầu
  return pts;
}

/**
 * context: vật thể xung quanh để nhận ra bãi (sông, công viên, đường) – toạ độ cùng khung (m).
 * kind: water | park | road | city (dãy nhà) | terminal (nhà ga). Chỉ mang tính minh hoạ.
 */
export const BUILDING_LAYOUTS = {
  BACHDANG: {
    name: 'Bãi xe Bến Bạch Đằng',
    note: 'Dải hẹp dọc bờ sông Sài Gòn, mặt tiền Tôn Đức Thắng. 1 dãy 6 khu, lưu thông 1 chiều vào trái ra phải.',
    build(floor) {
      return layoutFloor({
        floor,
        rows: [{ side: 1, zones: ZONE_SUFFIXES }],
        oneWay: true,
        gates: (L, D, a0, a1) => (floor === 1
          ? [
            { kind: 'in', label: 'Vào', x: END_LANE / 2, y: 0 },
            { kind: 'out', label: 'Ra', x: L - END_LANE / 2, y: 0 },
          ]
          : [{ kind: 'ramp', label: 'Ramp', x: L / 2, y: (a0 + a1) / 2 }]),
      });
    },
    context: (L, D) => [
      { kind: 'water', label: 'SÔNG SÀI GÒN', x0: -20, x1: L + 20, y0: D + 4, y1: D + 34 },
      { kind: 'road', label: 'ĐƯỜNG TÔN ĐỨC THẮNG', x0: -20, x1: L + 20, y0: -12, y1: -2 },
      { kind: 'city', x0: -75, x1: -24, y0: -2, y1: D + 30, tall: 1.4 },
      { kind: 'city', x0: L + 24, x1: L + 75, y0: -2, y1: D + 30, tall: 1.4 },
    ],
  },
  LEVANTAM: {
    name: 'Bãi xe Lê Văn Tám',
    note: 'Biên trái cong theo công viên Lê Văn Tám, mặt tiền Hai Bà Trưng. 2 dãy 3 khu hai bên lối đi chính.',
    build(floor) {
      return layoutFloor({
        floor,
        rows: [
          { side: 1, zones: ['A', 'B', 'C'] },
          { side: -1, zones: ['D', 'E', 'F'] },
        ],
        oneWay: false,
        outlineFn: (L, D) => bulge(L, D, { left: 3 }),
        gates: (L, D, a0, a1) => (floor === 1
          ? [
            { kind: 'in', label: 'Vào (phía công viên)', x: END_LANE / 2, y: D },
            { kind: 'out', label: 'Ra (Hai Bà Trưng)', x: L - END_LANE / 2, y: D },
          ]
          : [{ kind: 'ramp', label: 'Ramp', x: L - END_LANE / 2, y: (a0 + a1) / 2 }]),
      });
    },
    context: (L, D) => [
      { kind: 'park', label: 'CÔNG VIÊN LÊ VĂN TÁM', x0: -34, x1: -6, y0: -4, y1: D + 4 },
      { kind: 'road', label: 'ĐƯỜNG HAI BÀ TRƯNG', x0: -40, x1: L + 20, y0: -12, y1: -2 },
      { kind: 'road', label: '', x0: -40, x1: L + 20, y0: D + 2, y1: D + 9 },
      { kind: 'city', x0: -40, x1: L + 30, y0: D + 12, y1: D + 30 },
      { kind: 'city', x0: L + 26, x1: L + 60, y0: -2, y1: D, tall: 0.8 },
    ],
  },
  TSN: {
    name: 'Bãi xe Tân Sơn Nhất',
    note: 'Khu đón/trả khách sân bay, mặt trước cong theo làn đón khách. 2 dãy 3 khu, cổng chính giữa.',
    build(floor) {
      return layoutFloor({
        floor,
        rows: [
          { side: 1, zones: ['A', 'B', 'C'] },
          { side: -1, zones: ['D', 'E', 'F'] },
        ],
        oneWay: false,
        outlineFn: (L, D) => bulge(L, D, { front: 2.5 }),
        gates: (L, D, a0, a1) => (floor === 1
          ? [{ kind: 'in', label: 'Cổng vào chính', x: END_LANE / 2, y: -1.5 }]
          : [{ kind: 'ramp', label: 'Ramp', x: END_LANE / 2, y: (a0 + a1) / 2 }]),
      });
    },
    context: (L, D) => [
      { kind: 'road', label: 'LÀN ĐÓN / TRẢ KHÁCH', x0: -20, x1: L + 20, y0: -14, y1: -5 },
      { kind: 'road', label: 'ĐƯỜNG TRƯỜNG SƠN — SÂN BAY', x0: -20, x1: L + 20, y0: D + 3, y1: D + 13 },
      { kind: 'terminal', x0: -10, x1: L + 10, y0: D + 18, y1: D + 40 },
    ],
  },
};

/** Toàn bộ tầng của một bãi seed. */
export function buildBuilding(key) {
  const b = BUILDING_LAYOUTS[key];
  if (!b) return null;
  const floors = [];
  for (let f = 1; f <= FLOOR_COUNT; f++) floors.push(b.build(f));
  const { length, depth } = floors[0].size;
  return {
    key,
    name: b.name,
    note: b.note,
    floors,
    size: { length, depth },
    context: b.context(length, depth),
    stats: {
      total: floors.reduce((n, f) => n + f.slots.length, 0),
      floors: floors.length,
      zonesPerFloor: floors[0].zones.length,
    },
  };
}
