import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DoubleSide, MeshBasicMaterial } from 'three';
import { useMapApi } from '../core/MapContext';
import { getLiveView } from '../core/liveView';
import { markerScale } from '../core/presets';
import { parseCssColor, pulseAt, topTexture } from './markerArt';

/** Thứ tự vẽ: nền 0–1 → chữ 2 → vầng sáng 3 → khối 4 (xem SvgGround ORDER). */
const HALO_ORDER = 3;
const BLOCK_ORDER = 4;
/** Vầng sáng nằm trên mọi lớp nền (nền cao tối đa ~1,5 – xem SvgGround). */
const HALO_Y = 2;
const noRaycast = () => null;
/** Con trỏ tay khi rê lên khối (đặt trên chính thẻ canvas, đè cursor 'grab' của vùng bản đồ). */
const setCursor = (el, value) => { el.style.cursor = value; };

function sideMaterial(css) {
  const { color, alpha } = parseCssColor(css);
  return new MeshBasicMaterial({
    color, transparent: alpha < 1, opacity: alpha, side: DoubleSide, depthWrite: alpha >= 1, toneMapped: false,
  });
}

/**
 * Khối đánh dấu tỉnh/bãi như mockup: hộp cao `h` (mặt N–S màu `side`, mặt Đ–T màu `side2`, có thể bán
 * trong suốt), mặt trên bo góc có viền, vầng sáng nhấp nháy dưới chân. Mặt đáy phóng theo zoom
 * (ck/mk của mockup) còn chiều cao giữ nguyên.
 */
export default function Marker3D({
  x, y, size, h, radius, border, top, ring, side, side2, halo, haloSize, letter, letterSize, label, onPick,
}) {
  const store = useMapApi();
  const canvas = useThree((s) => s.gl.domElement);
  const group = useRef(null);
  const haloRef = useRef(null);

  const sides = useMemo(() => {
    const s = sideMaterial(side), s2 = sideMaterial(side2);
    const hidden = new MeshBasicMaterial({ visible: false });
    return { list: [s2, s2, hidden, hidden, s, s], dispose: () => [s, s2, hidden].forEach((m) => m.dispose()) };
  }, [side, side2]);
  useEffect(() => sides.dispose, [sides]);

  const haloColor = useMemo(() => (halo ? parseCssColor(halo) : null), [halo]);
  const tex = topTexture({ size, radius, border, ring, fill: top, letter, letterSize });

  useFrame(() => {
    const { device, level } = store.getState();
    const k = markerScale(device, level, getLiveView(store).zoom);
    group.current?.scale.set(k, 1, k);
    const m = haloRef.current;
    if (m && haloColor) {
      const s = pulseAt(performance.now());
      m.scale.setScalar(1 + 0.5 * s);
      m.material.opacity = haloColor.alpha * (0.9 - 0.6 * s);
    }
  });

  const handlers = {
    onClick: (e) => {
      e.stopPropagation();
      if (store.getState().justDragged) return;
      onPick?.();
    },
    onPointerOver: (e) => { e.stopPropagation(); setCursor(canvas, 'pointer'); },
    onPointerOut: () => setCursor(canvas, ''),
  };
  useEffect(() => () => setCursor(canvas, ''), [canvas]);

  return (
    <group ref={group} position={[x, 0, y]} name={label}>
      {haloColor && (
        <mesh ref={haloRef} rotation-x={-Math.PI / 2} position-y={HALO_Y} renderOrder={HALO_ORDER} raycast={noRaycast}>
          <circleGeometry args={[haloSize / 2, 48]} />
          <meshBasicMaterial color={haloColor.color} transparent opacity={haloColor.alpha * 0.9} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      <mesh position-y={h / 2} material={sides.list} renderOrder={BLOCK_ORDER} {...handlers}>
        <boxGeometry args={[size, h, size]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={h + 0.05} renderOrder={BLOCK_ORDER} {...handlers}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={tex} transparent alphaTest={0.02} toneMapped={false} />
      </mesh>
    </group>
  );
}
