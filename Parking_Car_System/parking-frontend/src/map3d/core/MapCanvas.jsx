import { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import CameraRig from './CameraRig';
import DomSyncDriver from './DomSyncDriver';
import { MapStoreContext } from './MapContext';
import { deviceFor } from './presets';
import { useGestures } from './useGestures';

/**
 * Khung Three.js dùng chung cho cả 3 cấp bản đồ.
 * - frameloop="demand": chỉ vẽ khi camera/đối tượng đổi → mượt và đỡ tốn pin trên điện thoại.
 * - dpr tối đa 2: màn Retina vẫn nét nhưng không vẽ thừa điểm ảnh ở màn 3×.
 * - flat (không tone mapping): màu hiển thị đúng mã màu của mockup.
 * - Bộ thông số web/app chọn theo bề rộng khung (mockup Web vs App).
 * - backdrop: lớp trang trí dưới canvas (mây, chân trời); overlay: lớp HTML trên canvas (nhãn nổi,
 *   nút trong vùng 3D) – cùng nằm trong vùng nhận cử chỉ như <section> của mockup.
 */
export default function MapCanvas({ store, children, backdrop, overlay, className, style }) {
  const ref = useRef(null);
  useGestures(ref, store);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const apply = (w) => store.getState().setDevice(deviceFor(w));
    apply(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => apply(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [store]);

  useEffect(() => () => store.getState().dispose(), [store]);

  return (
    <div
      ref={ref}
      className={className}
      style={{ position: 'relative', overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: 'grab', ...style }}
    >
      {backdrop}
      <Canvas
        style={{ position: 'absolute', inset: 0 }}
        flat
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ fov: 30, near: 1, far: 100000, position: [0, 1000, 0] }}
        onPointerMissed={() => store.getState().tapEmpty()}
      >
        <MapStoreContext.Provider value={store}>
          <CameraRig />
          <DomSyncDriver />
          {children}
        </MapStoreContext.Provider>
      </Canvas>
      {overlay}
    </div>
  );
}
