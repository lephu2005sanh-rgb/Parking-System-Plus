import { describe, expect, it } from 'vitest';
import countrySvg from '../data/country.svg?raw';
import citySvg from '../data/city-hcm.svg?raw';
import lotSvg from '../data/fpt-lot.svg?raw';
import { dashPolyline, fadeAt, parsePathData, parseSvgGround, strokePolyline } from './parseSvgGround';

const triArea = (p, i) => Math.abs((p[i + 2] - p[i]) * (p[i + 5] - p[i + 1]) - (p[i + 4] - p[i]) * (p[i + 3] - p[i + 1])) / 2;
const totalArea = (pos) => { let a = 0; for (let i = 0; i < pos.length; i += 6) a += triArea(pos, i); return a; };

describe('parsePathData', () => {
  it('tách đường con, bỏ điểm trùng và điểm đóng lặp lại', () => {
    expect(parsePathData('M0 0L10 0L10 0L10 10L0 0ZM5 5L6 6')).toEqual([
      { pts: [[0, 0], [10, 0], [10, 10]], closed: true },
      { pts: [[5, 5], [6, 6]], closed: false },
    ]);
  });
});

describe('strokePolyline', () => {
  it('nét thẳng dài L, rộng w, đầu tròn ≈ L·w + π(w/2)²', () => {
    const out = [];
    strokePolyline([[0, 0], [100, 0]], false, 10, out);
    expect(totalArea(out)).toBeCloseTo(100 * 10 + Math.PI * 25, -1);
  });
});

describe('strokePolyline – khớp tròn phủ kín phía ngoài chỗ gấp', () => {
  const inside = (px, py, t, i) => {
    const s = (ax, ay, bx, by) => (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d1 = s(t[i], t[i + 1], t[i + 2], t[i + 3]), d2 = s(t[i + 2], t[i + 3], t[i + 4], t[i + 5]), d3 = s(t[i + 4], t[i + 5], t[i], t[i + 1]);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  const covered = (tri, x, y) => { for (let i = 0; i < tri.length; i += 6) if (inside(x, y, tri, i)) return true; return false; };

  for (const [name, pts, corner] of [
    ['rẽ một phía', [[0, 0], [100, 0], [100, 100]], [100, 0]],
    ['rẽ phía kia', [[0, 0], [100, 0], [100, -100]], [100, 0]],
  ]) {
    it(name, () => {
      const out = [];
      strokePolyline(pts, false, 20, out);
      // Mọi điểm cách góc gấp < 10 (bán kính nét) phải được phủ.
      for (let a = 0; a < 360; a += 15) {
        const x = corner[0] + 9 * Math.cos((a * Math.PI) / 180), y = corner[1] + 9 * Math.sin((a * Math.PI) / 180);
        expect(covered(out, x, y), `điểm (${x.toFixed(1)}, ${y.toFixed(1)})`).toBe(true);
      }
    });
  }
});

describe('parseSvgGround', () => {
  it('nền toàn quốc: chỉ hình nền nằm trong mask, 34 tỉnh + đảo ở lớp thường, 44 chữ', () => {
    const g = parseSvgGround(countrySvg);
    expect(g.masked.pos.length).toBe(12); // 1 hình chữ nhật = 2 tam giác
    expect(g.plain.pos.length).toBeGreaterThan(1000);
    expect(g.plain.col.length).toBe((g.plain.pos.length / 2) * 3);
    expect(g.texts).toHaveLength(44);
    expect(g.texts[0]).toMatchObject({ text: 'BIỂN ĐÔNG', size: 46, letterSpacing: 14, masked: false });
    expect(g.fade).toMatchObject({ cx: 1284, cy: 1484.5, rx: 1284 });
    expect(g.fade.ry).toBeCloseTo(1484.6, 0);
    expect(g.fade.stops.map((s) => s[0])).toEqual([0.62, 0.82, 0.97]);
  });

  it('nền TP.HCM: mọi thứ nằm trong mask, lớp trên cùng (chữ/đường) xếp trước', () => {
    const g = parseSvgGround(citySvg);
    expect(g.plain.pos.length).toBe(0);
    expect(g.masked.pos.length).toBeGreaterThan(1000);
    // Hình nền (#E7ECF8) là lớp dưới cùng → nằm cuối mảng sau khi đảo thứ tự
    const n = g.masked.col.length;
    expect(Array.from(g.masked.col.slice(n - 3)).map((v) => Math.round(v * 255))).toEqual([0xE7, 0xEC, 0xF8]);
    expect(g.texts).toHaveLength(11);
    expect(g.texts.every((t) => t.masked)).toBe(true);
    expect(g.texts.find((t) => t.text === 'SÔNG SÀI GÒN').rotate).toBe(-38);
  });

  it('độ mờ theo elip giống gradient của mask', () => {
    const { fade } = parseSvgGround(citySvg);
    expect(fadeAt(fade, 2400, 1500)).toBe(1);
    expect(fadeAt(fade, 2400 + 2400 * 0.72, 1500)).toBeCloseTo(0x9a / 255, 3);
    expect(fadeAt(fade, 2400 + 2400 * 0.95, 1500)).toBe(0);
  });
});

describe('parseSvgGround – thẻ dùng ở cấp bãi', () => {
  it('path có V/H, nhiều M trong một d', () => {
    expect(parsePathData('M1835 1300V1439M190 1300V1486')).toEqual([
      { pts: [[1835, 1300], [1835, 1439]], closed: false },
      { pts: [[190, 1300], [190, 1486]], closed: false },
    ]);
    expect(parsePathData('M0 0H10V5Z')).toEqual([{ pts: [[0, 0], [10, 0], [10, 5]], closed: true }]);
  });

  it('stroke-dasharray cắt đúng độ dài gạch, đầu mút butt không thêm diện tích', () => {
    const dashes = dashPolyline([[0, 0], [100, 0]], false, [16, 10]);
    expect(dashes.map((d) => d.pts[1][0] - d.pts[0][0])).toEqual([16, 16, 16, 16]);
    expect(dashes[3].pts[0][0]).toBe(78);
    const butt = [];
    strokePolyline([[0, 0], [16, 0]], false, 4, butt, 'butt');
    expect(totalArea(butt)).toBeCloseTo(64, 5);
  });

  it('mặt bằng bãi FPT: polygon khuôn viên, làn, chữ zone có translate + rotate', () => {
    const g = parseSvgGround(lotSvg);
    expect(g.fade).toBeNull();
    expect(g.plain.pos.length).toBeGreaterThan(100);
    const zoneA = g.texts.find((t) => t.text === 'ZONE A');
    expect(zoneA).toMatchObject({ x: 1682.4, y: 749.9, rotate: 89.7, size: 30, letterSpacing: 8 });
    expect(g.texts.find((t) => t.text.startsWith('KHUÔN VIÊN'))).toMatchObject({ x: 1000, y: 710 });
  });
});
