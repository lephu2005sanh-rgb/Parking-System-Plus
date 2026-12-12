import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapStore } from './mapStore';

describe('mapStore navigation (FRS-30 mục 7–9, giống mockup)', () => {
  let store;
  const s = () => store.getState();

  beforeEach(() => { vi.useFakeTimers(); store = createMapStore({ device: 'web' }); });
  afterEach(() => { s().dispose(); vi.useRealTimers(); });

  it('starts at country home', () => {
    expect(s().level).toBe('country');
    expect(s().view).toEqual({ rot: 0, tilt: 26, zoom: 0.27, tx: 20, ty: 230 });
  });

  it('select flies to the object, tapping it again deselects to home', () => {
    s().select(5, { x: 1500, y: 2500 });
    expect(s().sel.country).toBe(5);
    expect(s().view).toMatchObject({ tx: 1500 - 1284, ty: 2500 - 1484.5, zoom: 0.62 });
    s().select(5, { x: 1500, y: 2500 });
    expect(s().sel.country).toBe(-1);
    expect(s().view.zoom).toBe(0.27);
  });

  it('tap on empty deselects, but not right after a drag', () => {
    s().select(1, { x: 100, y: 100 });
    store.setState({ justDragged: true });
    s().tapEmpty();
    expect(s().sel.country).toBe(1);
    s().tapEmpty();
    expect(s().sel.country).toBe(-1);
  });

  it('enter dives 420 ms, then the child level grows from half zoom', () => {
    s().select(3, { x: 1700, y: 2600 });
    s().enter(3, { x: 1700, y: 2600 });
    expect(s().level).toBe('country');
    expect(s().view.zoom).toBeCloseTo(Math.min(1.4, 0.62 * 2.6));
    s().select(0, { x: 0, y: 0 }); // bị chặn khi đang chuyển cấp
    expect(s().sel.country).toBe(3);
    vi.advanceTimersByTime(420);
    expect(s().level).toBe('map');
    expect(s().instant).toBe(true);
    expect(s().view).toMatchObject({ rot: -18, tilt: 38, zoom: 0.18, tx: -11, ty: -98 });
    vi.advanceTimersByTime(40);
    expect(s().view.zoom).toBe(0.36);
    expect(s().instant).toBe(false);
  });

  it('back button: deselect first, then up exactly one level with the parent still selected', () => {
    s().enter(3, { x: 1700, y: 2600 });
    vi.advanceTimersByTime(500);
    s().select(0, { x: 3447, y: 991 });
    s().enter(0, { x: 3447, y: 991 });
    vi.advanceTimersByTime(500);
    expect(s().level).toBe('lot');

    s().select(7, { x: 1000, y: 600 });
    s().headBack();
    expect(s().level).toBe('lot');
    expect(s().sel.lot).toBe(-1);

    s().headBack();
    expect(s().level).toBe('map');
    expect(s().sel.map).toBe(0);
    expect(s().view).toMatchObject({ rot: -18, tilt: 38, tx: 3447 - 2400, ty: 991 - 1500 });
    expect(s().view.zoom).toBeCloseTo(0.8 * 2.2);
    vi.advanceTimersByTime(40);
    expect(s().view.zoom).toBe(0.8);

    s().headBack(); // bỏ chọn bãi
    s().headBack(); // lên toàn quốc
    expect(s().level).toBe('country');
    expect(s().sel.country).toBe(3);
  });

  it('wheel out at minimum zoom goes up a level, never past the root', () => {
    s().enter(3, { x: 1700, y: 2600 });
    vi.advanceTimersByTime(500);
    store.setState({ view: { ...s().view, zoom: 0.3 } });
    s().wheel(100);
    expect(s().level).toBe('country');
    vi.advanceTimersByTime(40);
    store.setState({ view: { ...s().view, zoom: 0.2 } });
    s().wheel(100);
    expect(s().level).toBe('country');
    expect(s().view.zoom).toBe(0.2);
  });

  it('mobile uses the app presets', () => {
    const m = createMapStore({ device: 'mobile' });
    expect(m.getState().view).toEqual({ rot: 0, tilt: 26, zoom: 0.82, tx: 20, ty: -10 });
  });
});
