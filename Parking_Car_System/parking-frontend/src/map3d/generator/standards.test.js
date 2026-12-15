import { describe, expect, it } from 'vitest';
import { LAYOUT_PRESETS, generateLot, pointInPolygon, slotCorners } from './lotGenerator';
import { QCVN13, checkStandards } from './standards';

describe('standards (QCVN 13:2018 điều 2.2.1.25)', () => {
  it('flags stalls smaller than 5 × 2.3 m', () => {
    const r = checkStandards({ stallW: 2.2, stallL: 4.8, aisle: 6, angle: 90 });
    expect(r.filter((x) => x.level === 'error')).toHaveLength(2);
    const ok = checkStandards({ stallW: 2.5, stallL: 5, aisle: 6, angle: 90 });
    expect(ok.every((x) => x.level === 'ok')).toBe(true);
  });

  it('treats aisle width only as advice (not verified)', () => {
    const r = checkStandards({ stallW: 2.5, stallL: 5, aisle: 4, angle: 90 });
    expect(r.find((x) => x.text.startsWith('Làn')).level).toBe('advice');
  });

  it('places accessible stalls 3.5 m wide without overlaps', () => {
    const lot = generateLot({ length: 80, depth: 50, ...LAYOUT_PRESETS.perpendicular, accessible: 2 });
    const acc = lot.slots.filter((s) => s.accessible);
    expect(acc).toHaveLength(2);
    expect(acc.every((s) => s.w === QCVN13.accessibleW && s.zone === 'A')).toBe(true);
    const row = lot.slots.filter((s) => s.zone === 'A' && Math.abs(s.y - acc[0].y) < 0.01).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBeGreaterThanOrEqual((row[i].w + row[i - 1].w) / 2 - 1e-6);
    for (const s of lot.slots) for (const c of slotCorners(s)) expect(pointInPolygon(c, lot.outline)).toBe(true);
    expect(checkStandards({}, lot.slots).some((x) => x.level === 'error')).toBe(false);
  });
});
