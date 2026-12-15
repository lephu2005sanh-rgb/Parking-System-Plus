import { describe, expect, it } from 'vitest';
import { lotFromDxf } from './dxf';
import { buildLayoutImport, lotFromStoredLayout, sampleDxf } from './cadImport';

describe('cadImport', () => {
  const { lot } = lotFromDxf(sampleDxf());

  it('names zones and codes like the seed data (T<floor>-A-01)', () => {
    const { payload, zones } = buildLayoutImport(lot, { floorNumber: 3, vehicleTypeId: '2', sourceName: 'x.dxf' });
    expect(payload.vehicleTypeId).toBe(2);
    expect(zones.map((z) => z.name).sort()).toEqual(['T3-A', 'T3-B']);
    const codes = payload.zones.flatMap((z) => z.slotCodes);
    expect(codes).toHaveLength(lot.slots.length);
    expect(new Set(codes).size).toBe(codes.length);
    for (const z of payload.zones) for (const c of z.slotCodes) expect(c.startsWith(`${z.name}-`)).toBe(true);
    expect(payload.layout.slots.filter((s) => s.accessible)).toHaveLength(2);
  });

  it('reports codes already used in the building', () => {
    const { conflicts } = buildLayoutImport(lot, {
      floorNumber: 1, vehicleTypeId: 1, existingCodes: new Set(['T1-A-01', 'Z-99']),
    });
    expect(conflicts).toEqual(['T1-A-01']);
  });

  it('turns a stored layout back into a drawable lot', () => {
    const { payload } = buildLayoutImport(lot, { floorNumber: 1, vehicleTypeId: 1 });
    const back = lotFromStoredLayout(JSON.parse(JSON.stringify(payload.layout)));
    expect(back.slots).toHaveLength(lot.slots.length);
    expect(back.zones.map((z) => z.zone).sort()).toEqual(['T1-A', 'T1-B']);
    expect(back.stats.area).toBeCloseTo(lot.stats.area, 0);
  });
});
