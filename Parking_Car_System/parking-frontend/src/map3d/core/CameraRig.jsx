import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useMapApi } from './MapContext';
import { setLiveView } from './liveView';
import { effScale, PLANES, preset } from './presets';
import { cameraFromView, lerpView, VIEW_EASE, VIEW_TRANSITION_MS } from './viewMath';

/**
 * Đặt camera theo view trong store. Chuyển cảnh 0,45 s cubic-bezier(.2,.8,.2,1) như CSS của mockup;
 * `instant` (đang kéo / nhịp "nở" khi đổi cấp) thì áp ngay.
 * Canvas chạy frameloop="demand": chỉ vẽ khi view đổi hoặc đang chuyển cảnh.
 */
export default function CameraRig() {
  const store = useMapApi();
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const anim = useRef({ cur: null, from: null, to: null, start: 0, level: null, device: null });

  useEffect(
    () => store.subscribe((s, prev) => {
      if (s.view !== prev.view || s.level !== prev.level || s.device !== prev.device || s.instant !== prev.instant) invalidate();
    }),
    [store, invalidate],
  );
  useEffect(() => { invalidate(); }, [size, invalidate]);

  useFrame(({ camera, size: viewport }) => {
    const s = store.getState();
    const a = anim.current;
    const now = performance.now();

    if (!a.cur || s.instant || a.level !== s.level || a.device !== s.device) {
      a.cur = { ...s.view };
      a.to = s.view;
      a.from = null;
      a.level = s.level;
      a.device = s.device;
    } else if (a.to !== s.view) {
      a.from = { ...a.cur };
      a.to = s.view;
      a.start = now;
    }
    if (a.from) {
      const k = Math.min(1, (now - a.start) / VIEW_TRANSITION_MS);
      a.cur = lerpView(a.from, a.to, VIEW_EASE(k));
      if (k < 1) invalidate();
      else a.from = null;
    }
    setLiveView(store, a.cur);

    const p = preset(s.device, s.level);
    const eff = effScale(s.device, a.cur.zoom);
    const c = cameraFromView({ ...a.cur, zoom: eff }, PLANES[s.level], viewport.height, p.persp(eff), p.originY);
    camera.fov = c.fov;
    camera.aspect = viewport.width / viewport.height;
    camera.near = Math.max(1, c.distance * 0.02);
    camera.far = c.distance * 6;
    camera.position.set(c.position[0], c.position[1], c.position[2]);
    camera.up.set(c.up[0], c.up[1], c.up[2]);
    camera.lookAt(c.target[0], c.target[1], c.target[2]);
    camera.updateProjectionMatrix();
  });

  return null;
}
