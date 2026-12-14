import { describe, expect, it } from 'vitest';
import ctxHtml from '../data/fpt-context.html?raw';
import { parseSvgGround } from '../ground/parseSvgGround';
import { parseLotContext, parseRgba } from './parseLotContext';

describe('parseLotContext – khu xung quanh bãi FPT', () => {
  const ctx = parseLotContext(ctxHtml);

  it('tách nền SVG, tường và mái; cả khối nằm dưới mặt bằng 6 px', () => {
    expect(ctx.base).toBe(-6);
    expect(ctx.walls).toHaveLength(183);
    expect(ctx.roofs).toHaveLength(35);
    expect(ctx.walls[0]).toMatchObject({ x0: -1573, y0: 2786, h: 70 });
    expect(ctx.walls[0].x1).toBeCloseTo(-1614.99, 1);
    expect(ctx.roofs[0].pts[0]).toEqual([-1573, 2785]);
    expect(ctx.roofs[0]).toMatchObject({ h: 70, width: 5 });
  });

  it('nền có mask mờ dần tròn r = 4200 quanh tâm bãi và tên đường / rạch', () => {
    const g = parseSvgGround(ctx.svg);
    expect(g.fade).toMatchObject({ cx: 1000, cy: 670, rx: 4200, ry: 4200 });
    expect(g.masked.pos.length).toBeGreaterThan(1000);
    expect(g.texts.map((t) => t.text)).toEqual(['ĐƯỜNG N10', 'ĐƯỜNG D1', 'VÒNG XOAY', 'RẠCH GÒ CÔNG']);
  });

  it('nhãn địa điểm (tên toà nhà / trường) kèm vị trí và độ cao', () => {
    expect(ctx.labels.map((l) => l.name)).toContain('Viện Công Nghệ Cao HUTECH');
    expect(ctx.labels[0]).toMatchObject({ x: 877, y: 2166, z: 130 });
  });

  it('màu rgba', () => {
    expect(parseRgba('rgba(255,0,51,0.5)')).toEqual([1, 0, 0.2, 0.5]);
    expect(parseRgba('#FF0000')).toEqual([1, 0, 0, 1]);
  });
});
