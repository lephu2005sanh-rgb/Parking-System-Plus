import { Suspense, useEffect, useMemo, useState } from 'react';
import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import { Text } from '@react-three/drei';
import { DEG } from '../core/viewMath';
import { MAP_FONT_800 } from './fonts';
import { createGroundMaterial } from './groundMaterial';
import { fadeAt, parseSvgGround } from './parseSvgGround';
import { loadLotContext } from '../lot/lotContext';

/** Nguồn SVG từng cấp – tải lười để cấp TP.HCM chỉ tải khi người dùng đi vào. */
const SOURCES = {
  country: () => import('../data/country.svg?raw').then((m) => m.default),
  map: () => import('../data/city-hcm.svg?raw').then((m) => m.default),
  lot: () => import('../data/fpt-lot.svg?raw').then((m) => m.default),
  lotCtx: () => loadLotContext().then((c) => c.svg),
};

/** Kết quả đọc SVG được giữ lại: quay lại một cấp không phải tam giác hoá lần nữa. */
const cache = new Map();

function load(key) {
  if (!cache.has(key)) {
    const entry = { data: null, promise: null };
    entry.promise = SOURCES[key]().then((svg) => {
      const parsed = parseSvgGround(svg);
      entry.data = { ...parsed, masked: toGeometry(parsed.masked), plain: toGeometry(parsed.plain) };
      return entry.data;
    });
    cache.set(key, entry);
  }
  return cache.get(key);
}

function toGeometry({ pos, col, y }) {
  if (!pos.length) return null;
  const n = pos.length / 2;
  const xyz = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    xyz[i * 3] = pos[i * 2];
    xyz[i * 3 + 1] = y[i];
    xyz[i * 3 + 2] = pos[i * 2 + 1];
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  g.setAttribute('aColor', new Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

function useGround(key) {
  const entry = load(key);
  const [data, setData] = useState(entry.data);
  useEffect(() => {
    let alive = true;
    // Luôn chờ promise (đã xong thì chạy ở microtask kế): dữ liệu có thể về giữa lúc render và lúc
    // effect chạy, nếu chỉ kiểm tra entry.data thì lần render đó giữ mãi kết quả rỗng.
    entry.promise.then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [entry]);
  return data ?? entry.data;
}

/** Nền không nhận chạm: chạm vào nền = chạm chỗ trống (Canvas onPointerMissed → tapEmpty). */
const noRaycast = () => null;

/** Vật liệu gốc cho chữ: không ghi depth để chữ nằm phẳng trên nền mà không che nhau. */
const textBase = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });

/** Khoảng nâng thêm (đơn vị = px mặt bằng) của lớp thường và chữ so với đỉnh nhóm masked. */
const ABOVE = { plain: 0.3, text: 0.6 };
/**
 * Thứ tự vẽ cố định (không để three tự xếp theo khoảng cách – các lớp nền đồng phẳng):
 * nền mờ 0 → lớp thường 1 → chữ 2; vầng sáng 3 và khối 4 (Marker3D).
 */
const ORDER = { masked: 0, plain: 1, text: 2 };

/**
 * Nền bản đồ dựng từ SVG của mockup: lớp mờ dần theo elip (mask), lớp tô thường và chữ.
 * Giữ nguyên toạ độ px của mockup: điểm (x, y) trên mặt bằng → (x, y0, y) trong thế giới.
 * @param {number} [y]     độ cao đặt nền (cấp bãi: khu xung quanh nằm ở −6 như translateZ(-6px)).
 * @param {number} [order] cộng vào thứ tự vẽ (cấp bãi: mặt bằng bãi vẽ sau khu xung quanh).
 */
export default function SvgGround({ source, y = 0, order = 0, visible = true }) {
  const data = useGround(source);
  const materials = useMemo(
    () => (data ? { masked: createGroundMaterial(data.fade, true), plain: createGroundMaterial(data.fade, false) } : null),
    [data],
  );
  useEffect(() => () => { materials?.masked.dispose(); materials?.plain.dispose(); }, [materials]);
  if (!data) return null;

  return (
    <group position-y={y} visible={visible}>
      {data.masked && (
        <mesh geometry={data.masked} material={materials.masked} renderOrder={ORDER.masked + order} raycast={noRaycast} frustumCulled={false} />
      )}
      {data.plain && (
        <mesh geometry={data.plain} material={materials.plain} position-y={data.maskedHeight + ABOVE.plain} renderOrder={ORDER.plain + order} raycast={noRaycast} frustumCulled={false} />
      )}
      <Suspense fallback={null}>
        {data.texts.map((t, i) => (
          <Text
            key={i}
            font={MAP_FONT_800}
            material={textBase}
            position={[t.x, data.maskedHeight + ABOVE.text, t.y]}
            rotation={[-Math.PI / 2, 0, -t.rotate * DEG]}
            fontSize={t.size}
            letterSpacing={t.letterSpacing / t.size}
            color={t.color}
            fillOpacity={t.masked ? fadeAt(data.fade, t.x, t.y) : 1}
            anchorX="center"
            anchorY="middle"
            renderOrder={ORDER.text + order}
            raycast={noRaycast}
          >
            {t.text}
          </Text>
        ))}
      </Suspense>
    </group>
  );
}
