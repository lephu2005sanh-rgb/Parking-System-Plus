// Trang xem thử bãi đỗ 3D sinh từ mẫu (route /map3d/preview).
// Không gọi API: kích thước ô/làn là số mặc định phổ biến, trạng thái ô là dữ liệu giả có seed cố định.
// Đây là "sơ đồ minh hoạ", không phải bản vẽ thật của bãi nào.
import { useMemo, useState } from 'react';
import { Shape } from 'three';
import { Canvas } from '@react-three/fiber';
import { Billboard, OrbitControls, Text } from '@react-three/drei';
import { LAYOUT_PRESETS, generateLot } from './lotGenerator';
import { CARS, ST } from '../lot/lotModel';
import { MAP_FONT_800 } from '../ground/fonts';

/** Bãi mẫu. Kích thước ước lượng cho có hình dạng, không đo từ bãi thật. */
const SAMPLE_LOTS = {
  rect: { label: 'Bãi mẫu chữ nhật 90 × 50 m', length: 90, depth: 50 },
  lshape: {
    label: 'Bãi mẫu chữ L (khuyết góc)',
    length: 90,
    depth: 50,
    outline: [[0, 0], [90, 0], [90, 28], [55, 28], [55, 50], [0, 50]],
  },
  narrow: { label: 'Bãi mẫu hẹp dọc đường 120 × 22 m', length: 120, depth: 22 },
};

const PRESET_LABELS = {
  perpendicular: 'Đỗ vuông góc 90°',
  angled60: 'Đỗ chéo 60°',
  angled45: 'Đỗ chéo 45°',
  parallel: 'Đỗ song song',
};

// Trạng thái giả, cố định theo mã ô để ảnh chụp không đổi giữa các lần mở.
function mockStatus(code) {
  let h = 2166136261;
  for (const ch of code) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = ((h >>> 0) % 100) / 100;
  if (r < 0.45) return 'O';
  if (r < 0.55) return 'R';
  if (r < 0.6) return 'H';
  if (r < 0.63) return 'M';
  return 'A';
}

function Slot({ slot, status, carColor, selected, onSelect, toWorld }) {
  const [x, z] = toWorld(slot.x, slot.y);
  const st = ST[status];
  return (
    <group position={[x, 0, z]} rotation={[0, slot.heading, 0]}>
      {/* vạch sơn trắng = ô lớn hơn một chút nằm dưới */}
      <mesh position={[0, 0.02, 0]} onClick={(e) => { e.stopPropagation(); onSelect(slot.code); }}>
        <boxGeometry args={[slot.l, 0.02, slot.w]} />
        <meshStandardMaterial color={selected ? '#2563EB' : '#F8FAFC'} />
      </mesh>
      <mesh position={[0, 0.035, 0]}>
        <boxGeometry args={[slot.l - 0.24, 0.02, slot.w - 0.24]} />
        <meshStandardMaterial color={st.bg} />
      </mesh>
      {status === 'O' && carColor && (
        <group position={[0.15, 0, 0]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[4.3, 0.7, 1.8]} />
            <meshStandardMaterial color={carColor[2]} />
          </mesh>
          <mesh position={[-0.2, 1.15, 0]} castShadow>
            <boxGeometry args={[2.3, 0.55, 1.6]} />
            <meshStandardMaterial color={carColor[0]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function SlotLabel({ slot, status, toWorld }) {
  if (status === 'O') return null;
  const [x, z] = toWorld(slot.x, slot.y);
  return (
    <Text font={MAP_FONT_800} fontSize={0.55} color={ST[status].ink} position={[x, 0.06, z]}
      rotation={[-Math.PI / 2, 0, 0]} anchorX="center" anchorY="middle">
      {slot.code}
    </Text>
  );
}

function Arrow({ x, z, rot }) {
  return (
    <mesh position={[x, 0.04, z]} rotation={[-Math.PI / 2, 0, rot]}>
      <circleGeometry args={[0.9, 3]} />
      <meshStandardMaterial color="#FACC15" />
    </mesh>
  );
}

function LotScene({ lot, selected, onSelect }) {
  const { length, depth } = lot.size;
  // Mét → đơn vị three 1:1, tâm bãi ở gốc; y (sâu vào trong) → −z, đường nằm phía camera (+z).
  const toWorld = (x, y) => [x - length / 2, depth / 2 - y];

  const statuses = useMemo(() => lot.slots.map((s) => mockStatus(s.code)), [lot]);

  const shape = useMemo(
    () => polygonShape(lot.outline.map(([x, y]) => [x - length / 2, depth / 2 - y])),
    [lot.outline, length, depth],
  );

  const arrows = [];
  if (lot.oneWay) {
    for (const a of lot.aisles) {
      const yc = (a.y0 + a.y1) / 2;
      for (let x = a.x0 + 6; x < a.x1 - 3; x += 14) {
        const [wx, wz] = toWorld(x, yc);
        arrows.push(<Arrow key={`a${a.zone}${x}`} x={wx} z={wz} rot={0} />);
      }
    }
    for (const e of lot.endLanes) {
      const xc = (e.x0 + e.x1) / 2;
      for (let y = 6; y < depth - 3; y += 12) {
        const [wx, wz] = toWorld(xc, y);
        arrows.push(<Arrow key={`e${e.x0}${y}`} x={wx} z={wz} rot={e.dir > 0 ? Math.PI / 2 : -Math.PI / 2} />);
      }
    }
  }

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[40, 80, 50]} intensity={1.1} castShadow />
      {/* nền xung quanh + đường phía trước */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[length * 4, depth * 6]} />
        <meshStandardMaterial color="#D9E7D3" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, depth / 2 + 7]}>
        <planeGeometry args={[length + 80, 10]} />
        <meshStandardMaterial color="#9CA3AF" />
      </mesh>
      <Text font={MAP_FONT_800} fontSize={2.2} color="#F8FAFC" position={[0, 0, depth / 2 + 7]}
        rotation={[-Math.PI / 2, 0, 0]}>
        ĐƯỜNG (minh hoạ)
      </Text>
      {/* mặt nhựa trong ranh giới */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#4B5563" />
      </mesh>
      {arrows}
      {lot.slots.map((s, i) => (
        <Slot key={s.code} slot={s} status={statuses[i]} carColor={CARS[(i * 3) % CARS.length]}
          selected={selected === s.code} onSelect={onSelect} toWorld={toWorld} />
      ))}
      {lot.slots.map((s, i) => <SlotLabel key={`t${s.code}`} slot={s} status={statuses[i]} toWorld={toWorld} />)}
      {lot.aisles.map((a) => {
        const [wx, wz] = toWorld(a.x0 + 2.5, (a.y0 + a.y1) / 2);
        return (
          <Text key={`z${a.zone}`} font={MAP_FONT_800} fontSize={2} color="#FFFFFF" position={[wx, 0.06, wz]}
            rotation={[-Math.PI / 2, 0, 0]} anchorX="left">
            {`Khu ${a.zone}`}
          </Text>
        );
      })}
      {lot.gates.map((g) => {
        const [wx, wz] = toWorld(g.x, g.y);
        const color = g.kind === 'in' ? '#16A34A' : '#DC2626';
        return (
          <group key={g.kind} position={[wx, 0, wz]}>
            <mesh position={[-3, 1.2, 0]}><boxGeometry args={[0.4, 2.4, 0.4]} /><meshStandardMaterial color={color} /></mesh>
            <mesh position={[0, 2.2, 0]}><boxGeometry args={[6.4, 0.25, 0.25]} /><meshStandardMaterial color={color} /></mesh>
            <Billboard position={[0, 4, 0]}>
              <Text font={MAP_FONT_800} fontSize={2.2} color={color} outlineWidth={0.15} outlineColor="#fff">
                {g.label}
              </Text>
            </Billboard>
          </group>
        );
      })}
    </>
  );
}

// three.js Shape từ đa giác [x, z] (mặt phẳng XY rồi xoay −90° quanh X → z_world = −y_shape).
function polygonShape(points) {
  const s = new Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  return s;
}

function NumberField({ label, value, step = 0.1, min, onChange }) {
  return (
    <label className="lp-field">
      <span>{label}</span>
      <input type="number" value={value} step={step} min={min}
        onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export default function LotPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const [sampleKey, setSampleKey] = useState(params.get('lot') in SAMPLE_LOTS ? params.get('lot') : 'rect');
  const [presetKey, setPresetKey] = useState(params.get('layout') in LAYOUT_PRESETS ? params.get('layout') : 'perpendicular');
  const [dims, setDims] = useState(() => ({ ...LAYOUT_PRESETS[presetKey] }));
  const [selected, setSelected] = useState(null);

  const sample = SAMPLE_LOTS[sampleKey];
  const lot = useMemo(() => generateLot({ ...sample, ...dims }), [sample, dims]);
  const sel = lot.slots.find((s) => s.code === selected);

  const counts = lot.slots.reduce((acc, s) => {
    const k = mockStatus(s.code);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  const camDist = Math.max(lot.size.length, lot.size.depth) * 1.05;

  return (
    <div className="lp-root">
      <style>{CSS}</style>
      <aside className="lp-panel">
        <h1>Xem thử bãi 3D sinh từ mẫu</h1>
        <p className="lp-note">Sơ đồ minh hoạ – không phải bản vẽ thật. Kích thước ô, làn là số mặc định phổ biến
          (chưa đối chiếu QCVN 13:2018/BXD); trạng thái ô là dữ liệu giả.</p>

        <label className="lp-field">
          <span>Bãi mẫu</span>
          <select value={sampleKey} onChange={(e) => { setSampleKey(e.target.value); setSelected(null); }}>
            {Object.entries(SAMPLE_LOTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="lp-field">
          <span>Kiểu đỗ</span>
          <select value={presetKey} onChange={(e) => {
            setPresetKey(e.target.value);
            setDims({ ...LAYOUT_PRESETS[e.target.value] });
            setSelected(null);
          }}>
            {Object.keys(LAYOUT_PRESETS).map((k) => <option key={k} value={k}>{PRESET_LABELS[k] || k}</option>)}
          </select>
        </label>
        <div className="lp-grid">
          <NumberField label="Rộng ô (m)" value={dims.stallW} min={2} onChange={(v) => setDims((d) => ({ ...d, stallW: v }))} />
          <NumberField label="Dài ô (m)" value={dims.stallL} min={4} onChange={(v) => setDims((d) => ({ ...d, stallL: v }))} />
          <NumberField label="Làn xe (m)" value={dims.aisle} min={3} onChange={(v) => setDims((d) => ({ ...d, aisle: v }))} />
          <NumberField label="Góc (°)" value={dims.angle} step={15} min={0} onChange={(v) => setDims((d) => ({ ...d, angle: v }))} />
        </div>

        <div className="lp-stats">
          <div><b>{lot.stats.total}</b><span>ô đỗ</span></div>
          <div><b>{lot.stats.zones}</b><span>khu</span></div>
          <div><b>{lot.stats.areaPerSlot ?? '–'}</b><span>m²/ô</span></div>
        </div>
        <p className="lp-flow">{lot.oneWay ? 'Lưu thông 1 chiều: vào cổng trái, ra cổng phải.' : 'Lưu thông 2 chiều, vào/ra chung một cổng.'}</p>

        <ul className="lp-legend">
          {['A', 'R', 'H', 'O', 'M'].map((k) => (
            <li key={k}><i style={{ background: ST[k].strip }} />{ST[k].name}<em>{counts[k] || 0}</em></li>
          ))}
        </ul>

        {sel && (
          <div className="lp-sel">
            Ô <b>{sel.code}</b> · khu {sel.zone} · {ST[mockStatus(sel.code)].name}
          </div>
        )}
        <a className="lp-back" href="/map3d">← Về bản đồ 3D</a>
      </aside>

      <div className="lp-canvas">
        <Canvas shadows key={sampleKey} camera={{ position: [0, camDist * 0.95, camDist * 0.7], fov: 45 }}
          onPointerMissed={() => setSelected(null)}>
          <color attach="background" args={['#EEF2F7']} />
          <LotScene lot={lot} selected={selected} onSelect={setSelected} />
          <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.2} />
        </Canvas>
      </div>
    </div>
  );
}

const CSS = `
.lp-root{position:fixed;inset:0;display:flex;font-family:system-ui,sans-serif;color:#0f172a;background:#EEF2F7}
.lp-panel{width:300px;flex:none;padding:18px;overflow:auto;background:#fff;border-right:1px solid #e2e8f0}
.lp-panel h1{font-size:17px;margin:0 0 6px}
.lp-note{font-size:12px;line-height:1.45;color:#92400e;background:#fef3c7;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;margin:0 0 14px}
.lp-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#475569;margin-bottom:10px}
.lp-field select,.lp-field input{min-width:0;width:100%;box-sizing:border-box;font-size:14px;padding:7px 8px;border:1px solid #cbd5e1;border-radius:8px;color:#0f172a;background:#fff}
.lp-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}
.lp-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 8px}
.lp-stats div{background:#f1f5f9;border-radius:10px;padding:8px;text-align:center}
.lp-stats b{display:block;font-size:20px}
.lp-stats span{font-size:11px;color:#64748b}
.lp-flow{font-size:12px;color:#334155;margin:0 0 10px}
.lp-legend{list-style:none;padding:0;margin:0 0 12px;font-size:13px}
.lp-legend li{display:flex;align-items:center;gap:8px;padding:3px 0}
.lp-legend i{width:12px;height:12px;border-radius:3px}
.lp-legend em{margin-left:auto;font-style:normal;color:#64748b}
.lp-sel{font-size:13px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;margin-bottom:12px}
.lp-back{font-size:13px;color:#2563eb;text-decoration:none}
.lp-canvas{flex:1;min-width:0}
`;
