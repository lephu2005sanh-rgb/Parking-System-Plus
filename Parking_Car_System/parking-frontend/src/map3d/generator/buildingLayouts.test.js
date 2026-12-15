import { describe, expect, it } from 'vitest';
import { BUILDING_LAYOUTS, buildBuilding } from './buildingLayouts';
import { pointInPolygon, slotCorners } from './lotGenerator';

describe('buildingLayouts', () => {
  for (const key of Object.keys(BUILDING_LAYOUTS)) {
    it(`${key}: matches the seeded 2 floors × 6 zones × 6 slots`, () => {
      const b = buildBuilding(key);
      expect(b.stats.total).toBe(72);
      expect(b.floors).toHaveLength(2);
      const codes = b.floors.flatMap((f) => f.slots.map((s) => s.code));
      expect(new Set(codes).size).toBe(72);
      expect(codes).toContain('T1-A-01');
      expect(codes).toContain('T2-F-06');
      expect(codes.every((c) => /^T[12]-[A-F]-0[1-6]$/.test(c))).toBe(true);
      for (const f of b.floors) {
        for (const s of f.slots) {
          for (const c of slotCorners(s)) expect(pointInPolygon(c, f.outline)).toBe(true);
          expect(s.zone).toBe(s.code.slice(0, 4));
        }
        for (let i = 0; i < f.slots.length; i++) {
          for (let j = i + 1; j < f.slots.length; j++) {
            const a = f.slots[i];
            const c = f.slots[j];
            expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThanOrEqual(2.49);
          }
        }
      }
      // tầng 1 có cổng vào, tầng 2 lên bằng ramp
      expect(b.floors[0].gates.some((g) => g.kind === 'in')).toBe(true);
      expect(b.floors[1].gates.map((g) => g.kind)).toEqual(['ramp']);
    });
  }
});
