import { describe, expect, it } from 'vitest';
import { LAYOUT_PRESETS, generateLot, slotCorners } from './lotGenerator';
import { lotFromDxf, lotToDxf } from './dxf';

const sample = () => generateLot({
  length: 70, depth: 45, ...LAYOUT_PRESETS.angled60, accessible: 1,
  outline: [[0, 0], [70, 0], [70, 25], [40, 25], [40, 45], [0, 45]],
});

describe('dxf', () => {
  it('round-trips a generated lot (count, codes, accessible, gates)', () => {
    const lot = sample();
    const { lot: back, report } = lotFromDxf(lotToDxf(lot, slotCorners));
    expect(report.unit).toBe('m');
    expect(back.slots).toHaveLength(lot.slots.length);
    expect(new Set(back.slots.map((s) => s.code))).toEqual(new Set(lot.slots.map((s) => s.code)));
    expect(back.slots.filter((s) => s.accessible)).toHaveLength(1);
    expect(back.zones.map((z) => z.zone).sort()).toEqual(lot.zones.map((z) => z.zone).sort());
    expect(back.gates.map((g) => g.kind).sort()).toEqual(lot.gates.map((g) => g.kind).sort());
    const a = lot.slots[0];
    const b = back.slots.find((s) => s.code === a.code);
    expect(b.x).toBeCloseTo(a.x, 2);
    expect(b.w).toBeCloseTo(a.w, 2);
  });

  it('scales millimetre drawings and numbers unlabeled stalls by layer zone', () => {
    const rect = (x, y) => [[x, y], [x + 2500, y], [x + 2500, y + 5000], [x, y + 5000]];
    const lw = (layer, pts) => ['0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1', ...pts.flatMap(([x, y]) => ['10', x, '20', y])];
    const dxf = [
      '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'ENTITIES',
      ...lw('RANH', [[1000, 1000], [21000, 1000], [21000, 15000], [1000, 15000]]),
      ...lw('KHU-B', rect(2000, 2000)), ...lw('KHU-B', rect(4500, 2000)),
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n');
    const { lot } = lotFromDxf(dxf);
    expect(lot.size).toEqual({ length: 20, depth: 14 });
    expect(lot.slots.map((s) => s.code)).toEqual(['B-01', 'B-02']);
    expect(lot.slots[0].w).toBeCloseTo(2.5);
    expect(lot.slots[0].x).toBeCloseTo(2.25);
  });

  it('rejects drawings without stalls', () => {
    expect(() => lotFromDxf('0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n')).toThrow();
  });
});
