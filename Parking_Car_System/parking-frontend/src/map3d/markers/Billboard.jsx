import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { useMapApi } from '../core/MapContext';
import { addDomSync, setStyle } from '../core/domSync';

/**
 * Nhãn nổi bằng HTML (giữ nguyên nút bo tròn, gradient, đổ bóng của mockup) gắn vào điểm (x, y) trên mặt
 * bằng ở độ cao z. Mỗi khung hình chiếu điểm neo ra màn hình và phóng như mockup:
 * cỡ = phối cảnh × bbS × (mk ngang, mk·cos²t + sin²t đứng). Đáy giữa nhãn nằm đúng điểm neo.
 */
export default function Billboard({ x, y, z, children }) {
  const store = useMapApi();
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const v = new Vector3();
    return addDomSync(store, ({ camera, size, f, mk, bb, vf, cap }) => {
      v.set(x, z, y).applyMatrix4(camera.matrixWorldInverse);
      const depth = -v.z;
      if (depth <= 1) { setStyle(el, 'visibility', 'hidden'); return; }
      v.set(x, z, y).project(camera);
      const sx = ((v.x + 1) / 2) * size.width;
      const sy = ((1 - v.y) / 2) * size.height;
      let k = (f / depth) * bb;
      k *= cap(mk * k); // App: trần cỡ nhãn trên màn hình (presets.billboardCap)
      setStyle(el, 'transform', `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) scale(${(mk * k).toFixed(3)},${(vf * k).toFixed(3)}) translate(-50%,-100%)`);
      setStyle(el, 'zIndex', String(Math.round(100000 - depth)));
      setStyle(el, 'visibility', 'visible');
    });
  }, [store, x, y, z]);

  return <div ref={ref} className="pk-bb">{children}</div>;
}
