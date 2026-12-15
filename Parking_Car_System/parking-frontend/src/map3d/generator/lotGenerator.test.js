import { describe, expect, it } from 'vitest';
import { LAYOUT_PRESETS, generateLot, pointInPolygon, slotCorners, stallGeometry } from './lotGenerator';

const base = { length: 80, depth: 50, ...LAYOUT_PRESETS.perpendicular };

function overlaps(a, b) {
  // Hai ô cùng dãy / khác dãy không được chồng tâm quá gần (khoảng cách tâm < bề rộng ô).
  return Math.hypot(a.x - b.x, a.y - b.y) < Math.min(a.w, b.w) - 0.01;
}

describe('lotGenerator', () => {
  it('fits whole modules (aisle + 2 rows) into the depth', () => {
    const lot = generateLot(base);
    // 50 m / (6 + 2·5) = 3 mô-đun → 3 khu A, B, C
    expect(lot.zones.map((z) => z.zone)).toEqual(['A', 'B', 'C']);
    // dọc chiều dài: 80 − 2·6 = 68 m / 2,5 = 27 ô mỗi dãy, 2 dãy mỗi khu
    expect(lot.stats.total).toBe(27 * 2 * 3);
    expect(lot.slots[0].code).toBe('A-01');
  });

  it('keeps every slot inside the outline and without overlaps', () => {
    for (const preset of Object.values(LAYOUT_PRESETS)) {
      const lot = generateLot({ length: 70, depth: 45, ...preset });
      expect(lot.stats.total).toBeGreaterThan(0);
      for (const s of lot.slots) {
        for (const c of slotCorners(s)) expect(pointInPolygon(c, lot.outline)).toBe(true);
      }
      for (let i = 0; i < lot.slots.length; i++) {
        for (let j = i + 1; j < lot.slots.length; j++) expect(overlaps(lot.slots[i], lot.slots[j])).toBe(false);
      }
    }
  });

  it('drops slots that fall outside an irregular outline', () => {
    const full = generateLot(base);
    const lShape = [[0, 0], [80, 0], [80, 25], [40, 25], [40, 50], [0, 50]];
    const cut = generateLot({ ...base, outline: lShape });
    expect(cut.stats.total).toBeLessThan(full.stats.total);
    expect(cut.stats.total).toBeGreaterThan(0);
  });

  it('uses one-way flow with separate exit for angled stalls', () => {
    const lot = generateLot({ length: 70, depth: 40, ...LAYOUT_PRESETS.angled60 });
    expect(lot.oneWay).toBe(true);
    expect(lot.gates.map((g) => g.kind)).toEqual(['in', 'out']);
    expect(lot.aisles.every((a) => a.dir === 1)).toBe(true);
  });

  it('computes stall depth and pitch from the angle', () => {
    expect(stallGeometry({ angle: 90, stallW: 2.5, stallL: 5 })).toMatchObject({ depth: 5, pitch: 2.5 });
    const g60 = stallGeometry({ angle: 60, stallW: 2.5, stallL: 5 });
    expect(g60.depth).toBeCloseTo(5 * Math.sin(Math.PI / 3) + 2.5 * 0.5, 5);
    expect(g60.pitch).toBeCloseTo(2.5 / Math.sin(Math.PI / 3), 5);
  });
});
