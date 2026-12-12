import { describe, expect, it } from 'vitest';
import ctxHtml from '../data/fpt-context.html?raw';
import { parseSvgGround } from '../ground/parseSvgGround';
import { parseLotContext, parseRgba } from './parseLotContext';

describe('parseLotContext – khu xung quanh bãi FPT', () => {
  const ctx = parseLotContext(ctxHtml);

  it('tách nền SVG, tường và mái; cả khối nằm dưới mặt bằng 6 px', () => {
    expect(ctx.base).toBe(-6);
    expect(ctx.walls).toHaveLength(53);
    expect(ctx.roofs).toHaveLength(9);
    expect(ctx.walls[0]).toMatchObject({ x0: -204, y0: 2954, h: 70 });
    expect(ctx.walls[0].x1).toBeCloseTo(-204 + 113 * Math.cos((11.8 * Math.PI) / 180), 5);
    expect(ctx.roofs[0].pts[0]).toEqual([-204, 2954]);
    expect(ctx.roofs[0]).toMatchObject({ h: 70, width: 5 });
  });

  it('nền có mask mờ dần tròn r = 2900 quanh tâm bãi và tên đường D1', () => {
    const g = parseSvgGround(ctx.svg);
    expect(g.fade).toMatchObject({ cx: 1000, cy: 670, rx: 2900, ry: 2900 });
    expect(g.masked.pos.length).toBeGreaterThan(1000);
    expect(g.texts.map((t) => t.text)).toEqual(['ĐƯỜNG D1']);
  });

  it('màu rgba', () => {
    expect(parseRgba('rgba(255,0,51,0.5)')).toEqual([1, 0, 0.2, 0.5]);
    expect(parseRgba('#FF0000')).toEqual([1, 0, 0, 1]);
  });
});
