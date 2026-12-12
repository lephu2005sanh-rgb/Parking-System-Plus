import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { cameraFromView, cssProject, panFromDrag, rotateFromDrag, VIEW_EASE } from './viewMath';
import { PLANES } from './presets';

function threeProject([px, py], view, plane, vp, persp, originY) {
  const c = cameraFromView(view, plane, vp.h, persp, originY);
  const cam = new PerspectiveCamera(c.fov, vp.w / vp.h, 1, 1e6);
  cam.position.set(...c.position);
  cam.up.set(...c.up);
  cam.lookAt(...c.target);
  cam.updateMatrixWorld();
  const v = new Vector3(px, 0, py).project(cam);
  return [(v.x + 1) / 2 * vp.w, (1 - v.y) / 2 * vp.h];
}

describe('cameraFromView ≡ mockup CSS 3D', () => {
  const vp = { w: 1440, h: 900 };
  const cases = [
    ['country home (web)', 'country', { rot: 0, tilt: 26, zoom: 0.27, tx: 20, ty: 230 }, 4200, 0.55],
    ['city home (web)', 'map', { rot: -18, tilt: 38, zoom: 0.36, tx: -11, ty: -98 }, 4200, 0.56],
    ['lot home (web)', 'lot', { rot: -6, tilt: 50, zoom: 0.52, tx: 0, ty: -40 }, 4200, 0.56],
    ['lot zoomed, rotated (app)', 'lot', { rot: 137, tilt: 71, zoom: 2.1, tx: 300, ty: -200 }, 2600, 0.58],
    ['top-down, centred', 'map', { rot: 45, tilt: 5, zoom: 1, tx: 0, ty: 0 }, 4200, 0.5],
  ];
  for (const [name, level, view, persp, originY] of cases) {
    it(name, () => {
      const plane = PLANES[level];
      for (const pt of [[0, 0], [plane.W, 0], [plane.W / 2, plane.H / 2], [plane.W * 0.3, plane.H * 0.8], [plane.W, plane.H]]) {
        const css = cssProject(pt, view, plane, vp, persp, originY);
        if (!css) continue;
        const three = threeProject(pt, view, plane, vp, persp, originY);
        expect(three[0]).toBeCloseTo(css[0], 1);
        expect(three[1]).toBeCloseTo(css[1], 1);
      }
    });
  }
});

describe('gestures', () => {
  it('rotate drag matches mockup and clamps tilt', () => {
    expect(rotateFromDrag({ rot: 10, tilt: 50 }, 100, 0)).toEqual({ rot: -35, tilt: 50 });
    expect(rotateFromDrag({ rot: 0, tilt: 50 }, 0, -1000).tilt).toBe(88);
    expect(rotateFromDrag({ rot: 0, tilt: 50 }, 0, 1000).tilt).toBe(5);
  });

  it('pan follows the screen and stays inside limits', () => {
    const view = { rot: 0, tilt: 0, zoom: 1, tx: 0, ty: 0 };
    const p = panFromDrag({ tx: 0, ty: 0 }, 100, 0, view, { x: 1000, y: 1000 });
    expect(p.tx).toBeCloseTo(-100);
    expect(p.ty).toBeCloseTo(0);
    expect(panFromDrag({ tx: 0, ty: 0 }, -1e6, 0, view, { x: 1000, y: 1000 }).tx).toBe(1000);
  });

  it('ease is the CSS cubic-bezier(.2,.8,.2,1)', () => {
    expect(VIEW_EASE(0)).toBe(0);
    expect(VIEW_EASE(1)).toBe(1);
    expect(VIEW_EASE(0.5)).toBeGreaterThan(0.85); // nhanh đầu, chậm cuối
  });
});
