// Bản vẽ DXF đã đọc (lotFromDxf) → dữ liệu gửi POST /floors/{id}/layout.
// Đặt tên theo quy ước seed: khu "T1-A", ô "T1-A-01" (T + số tầng; tầng hầm B1-…). Bản vẽ đã ghi sẵn tiền tố tầng thì giữ nguyên.
import { LAYOUT_PRESETS, generateLot, slotCorners } from './lotGenerator';
import { lotToDxf } from './dxf';

const MAX_CODE = 20;
const r2 = (v) => Math.round(v * 100) / 100;

/** Bản vẽ mẫu (bãi chữ L đỗ chéo 60°, có 2 ô xe lăn) để thử khi chưa có file CAD thật. */
let sample;
export function sampleDxf() {
  sample ??= lotToDxf(generateLot({
    length: 72, depth: 46, ...LAYOUT_PRESETS.angled60, accessible: 2,
    outline: [[0, 0], [72, 0], [72, 24], [44, 24], [44, 46], [0, 46]],
  }), slotCorners);
  return sample;
}

/**
 * @param {object} lot   kết quả lotFromDxf().lot
 * @param {object} opt   { floorNumber, vehicleTypeId, sourceName, existingCodes?: Set<string> }
 * @returns {{ payload, zones: Array<{name,count}>, conflicts: string[], tooLong: string[] }}
 */
export function buildLayoutImport(lot, { floorNumber, vehicleTypeId, sourceName, existingCodes = new Set() }) {
  const n = Number(floorNumber);
  const prefix = n < 0 ? `B${Math.abs(n)}-` : `T${n}-`; // tầng hầm: B1-A-01
  const zoneName = (z) => (/^[TB]\d+-/i.test(z) ? z.toUpperCase() : `${prefix}${z}`);

  const byZone = new Map();
  const slots = lot.slots.map((s) => {
    const zone = zoneName(s.zone);
    if (!byZone.has(zone)) byZone.set(zone, []);
    const list = byZone.get(zone);
    let code = s.code.toUpperCase();
    if (code.startsWith(`${zone}-`)) {
      // đã đúng quy ước
    } else if (code.startsWith(`${s.zone.toUpperCase()}-`)) {
      code = `${prefix}${code}`;
    } else {
      code = `${zone}-${String(list.length + 1).padStart(2, '0')}`;
    }
    list.push(code);
    return {
      code, zone, x: r2(s.x), y: r2(s.y), heading: Math.round(s.heading * 1e4) / 1e4, w: r2(s.w), l: r2(s.l),
      ...(s.accessible ? { accessible: true } : {}),
    };
  });

  const zones = [...byZone.entries()].map(([name, codes]) => ({ name, slotCodes: codes }));
  const codes = slots.map((s) => s.code);
  return {
    payload: {
      vehicleTypeId: Number(vehicleTypeId),
      sourceName,
      zones,
      layout: {
        outline: lot.outline.map(([x, y]) => [r2(x), r2(y)]),
        size: { length: r2(lot.size.length), depth: r2(lot.size.depth) },
        gates: lot.gates.map((g) => ({ kind: g.kind, label: g.label, x: r2(g.x), y: r2(g.y) })),
        slots,
      },
    },
    zones: zones.map((z) => ({ name: z.name, count: z.slotCodes.length })),
    conflicts: codes.filter((c) => existingCodes.has(c)),
    tooLong: codes.filter((c) => c.length > MAX_CODE),
  };
}

/** Bản vẽ đã lưu (GET /floors/{id}/layout) → dạng lot cho bộ vẽ 3D. */
export function lotFromStoredLayout(layout) {
  const counts = new Map();
  for (const s of layout.slots) counts.set(s.zone, (counts.get(s.zone) || 0) + 1);
  const zones = [...counts.entries()].map(([zone, count]) => {
    const list = layout.slots.filter((s) => s.zone === zone);
    return {
      zone,
      count,
      label: { x: list.reduce((a, s) => a + s.x, 0) / count, y: list.reduce((a, s) => a + s.y, 0) / count },
    };
  });
  const area = Math.abs(layout.outline.reduce((s, p, i) => {
    const q = layout.outline[(i + 1) % layout.outline.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0)) / 2;
  return {
    outline: layout.outline,
    size: layout.size,
    oneWay: false,
    aisles: [],
    endLanes: [],
    gates: layout.gates || [],
    slots: layout.slots,
    zones,
    stats: { total: layout.slots.length, zones: zones.length, area, areaPerSlot: layout.slots.length ? area / layout.slots.length : null },
  };
}
