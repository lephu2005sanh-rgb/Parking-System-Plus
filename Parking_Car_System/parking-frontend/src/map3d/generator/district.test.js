import { describe, expect, it } from 'vitest';
import { districtArea, districtLayout, extendContext, overlaps } from './district';
import { buildBuilding } from './buildingLayouts';

describe('district', () => {
  for (const key of ['BACHDANG', 'LEVANTAM', 'TSN']) {
    it(`${key}: fills the area with blocks but never covers the lot or its surroundings`, () => {
      const b = buildBuilding(key);
      const { length: L, depth: D } = b.size;
      const area = districtArea(L, D);
      const context = extendContext(b.context, area);
      const d = districtLayout({ L, D, context, area });
      expect(d.buildings.length).toBeGreaterThan(25);
      const lot = { x0: 0, x1: L, y0: 0, y1: D };
      for (const bl of d.buildings) {
        const rect = { x0: bl.x - bl.w / 2, x1: bl.x + bl.w / 2, y0: bl.y - bl.d / 2, y1: bl.y + bl.d / 2 };
        expect(overlaps(rect, lot)).toBe(false);
        for (const c of context) {
          expect(overlaps(rect, { x0: c.x0, x1: c.x1, y0: Math.min(c.y0, c.y1), y1: Math.max(c.y0, c.y1) })).toBe(false);
        }
        expect(rect.x0).toBeGreaterThanOrEqual(area.x0);
        expect(rect.x1).toBeLessThanOrEqual(area.x1);
        expect(rect.y0).toBeGreaterThanOrEqual(area.y0);
        expect(rect.y1).toBeLessThanOrEqual(area.y1);
      }
      // đường chính / sông chạy hết bề ngang khu vực
      for (const c of context.filter((x) => x.kind === 'road' || x.kind === 'water')) {
        expect([c.x0, c.x1]).toEqual([area.x0, area.x1]);
      }
    });
  }
});
