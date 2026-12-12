import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useMapApi } from './MapContext';
import { getLiveView } from './liveView';
import { billboardCap, billboardScale, markerScale } from './presets';
import { DEG } from './viewMath';
import { runDomSync, setDomInvalidate } from './domSync';

/**
 * Chạy sau CameraRig trong cùng khung hình: tính sẵn các hệ số dùng chung rồi gọi các hàm đồng bộ DOM.
 * - f: số px màn hình trên 1 đơn vị thế giới ở độ sâu 1 (px = f / độ sâu).
 * - mk, bb: hệ số phóng khối và nhãn theo zoom đang hiển thị (mockup ck/mk và bbS).
 * - vf: tỉ lệ chiều đứng của nhãn – mockup phóng mk trong mặt bằng nên chiều đứng nhãn chỉ phóng
 *   mk·cos²(tilt) + sin²(tilt).
 */
export default function DomSyncDriver() {
  const store = useMapApi();
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    setDomInvalidate(store, invalidate);
    return () => setDomInvalidate(store, null);
  }, [store, invalidate]);

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const live = getLiveView(store);
    const { device, level } = store.getState();
    const t = live.tilt * DEG;
    const mk = markerScale(device, level, live.zoom);
    const cos2 = Math.cos(t) ** 2;
    runDomSync(store, {
      camera,
      size,
      live,
      f: size.height / 2 / Math.tan((camera.fov * DEG) / 2),
      mk,
      bb: billboardScale(device, level, live.zoom),
      vf: mk * cos2 + (1 - cos2),
      cap: (sx) => billboardCap(device, level, sx),
    });
  });
  return null;
}
