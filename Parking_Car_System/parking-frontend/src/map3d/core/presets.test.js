import { describe, expect, it } from 'vitest';
import { billboardCap, billboardScale, effScale, markerScale } from './presets';

// Công thức lấy từ mockup: web eff = zoom, app eff = 0,2·zoom;
// web ck = clamp(.42/eff, 1, 2.4), mk = clamp(.6/eff, 1, 2), bbS = clamp(1/eff, .9, 4|3);
// app ck = clamp(.4/eff, 1, 4), mk = clamp(.5/eff, 1, 4.5), bbS = clamp(.85/eff, .9, 9).
describe('presets – quy đổi zoom → tỉ lệ hiển thị như mockup', () => {
  it('eff theo thiết bị', () => {
    expect(effScale('web', 0.27)).toBeCloseTo(0.27);
    expect(effScale('mobile', 0.82)).toBeCloseTo(0.164);
  });

  it('hệ số phóng khối (ck/mk)', () => {
    expect(markerScale('web', 'country', 0.27)).toBeCloseTo(0.42 / 0.27);
    expect(markerScale('web', 'country', 0.1)).toBe(2.4);
    expect(markerScale('web', 'map', 0.36)).toBeCloseTo(0.6 / 0.36);
    expect(markerScale('mobile', 'country', 0.82)).toBeCloseTo(0.4 / 0.164);
    expect(markerScale('mobile', 'map', 0.62)).toBeCloseTo(0.5 / 0.124);
    expect(markerScale('web', 'lot', 0.52)).toBe(1);
  });

  it('hệ số phóng nhãn (bbS)', () => {
    expect(billboardScale('web', 'country', 0.27)).toBeCloseTo(1 / 0.27);
    expect(billboardScale('web', 'map', 0.2)).toBe(3);
    expect(billboardScale('mobile', 'country', 0.82)).toBeCloseTo(0.85 / 0.164);
    expect(billboardScale('mobile', 'lot', 1)).toBe(4.25);
  });
});

describe('billboardCap – trần cỡ nhãn trên màn hình App', () => {
  it('App: giới hạn hệ số phóng ngang ở 1,5, Web và cấp bãi không giới hạn', () => {
    expect(billboardCap('mobile', 'map', 3.4)).toBeCloseTo(1.5 / 3.4);
    expect(billboardCap('mobile', 'country', 1.2)).toBe(1);
    expect(billboardCap('web', 'map', 3.4)).toBe(1);
    expect(billboardCap('mobile', 'lot', 3.4)).toBe(1);
  });
});
