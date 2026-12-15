// Trang xem thử bãi đỗ 3D (route /map3d/preview):
//  - 3 bãi seed chưa có 3D (Bến Bạch Đằng, Lê Văn Tám, Tân Sơn Nhất) – bố cục theo sơ đồ 2D, đủ 2 tầng,
//    mã ô khớp DB (T1-A-01 …);
//  - bãi mẫu tự sinh từ kích thước + kiểu đỗ.
// Không gọi API: kích thước là ước lượng, trạng thái ô là dữ liệu giả có seed cố định → "sơ đồ minh hoạ".
import { useMemo, useState } from 'react';
import { Shape } from 'three';
import { Canvas } from '@react-three/fiber';
import { Billboard, OrbitControls, Text } from '@react-three/drei';
import { LAYOUT_PRESETS, generateLot } from './lotGenerator';
import { BUILDING_LAYOUTS, FLOOR_HEIGHT, buildBuilding } from './buildingLayouts';
import { CARS, ST } from '../lot/lotModel';
import { MAP_FONT_800 } from '../ground/fonts';
import {
  CarFleet, Crosswalks, Curb, District, GateModel, LampPosts, LaneMarkings, LotProps, Structure, Surroundings, WheelStops,
} from './PreviewScenery';
import { districtArea, extendContext } from './district';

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

function Slot({ slot, status, selected, onSelect, toWorld }) {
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

const GATE_COLORS = { in: '#16A34A', out: '#DC2626', ramp: '#0284C7' };
const CONTEXT_INK = { water: '#E0F2FE', park: '#14532D', road: '#F1F5F9' };
const EXPLODE_GAP = 10; // m – khoảng tách tầng khi xem "Cả 2 tầng"

/** Một tầng bãi: mặt nhựa, mũi tên chiều chạy, ô, nhãn, cổng. Nâng lên `lift` m. */
function FloorLayer({ lot, size, lift, selected, onSelect, raised, multiStorey }) {
  const { length, depth } = size;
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
      if (!e.dir) continue;
      const xc = (e.x0 + e.x1) / 2;
      for (let y = 6; y < depth - 3; y += 12) {
        const [wx, wz] = toWorld(xc, y);
        arrows.push(<Arrow key={`e${e.x0}${y}`} x={wx} z={wz} rot={e.dir > 0 ? Math.PI / 2 : -Math.PI / 2} />);
      }
    }
  }

  // Bãi seed có vị trí nhãn từng khu; bãi tự sinh ghi tên khu ở đầu làn.
  const zoneLabels = lot.zones.some((z) => z.label)
    ? lot.zones.map((z) => ({ key: z.zone, text: z.zone, pos: z.label, size: 1.3, anchor: 'center' }))
    : lot.aisles.map((a) => ({ key: a.zone, text: `Khu ${a.zone}`, pos: { x: a.x0 + 2.5, y: (a.y0 + a.y1) / 2 }, size: 2, anchor: 'left' }));

  const corners = [[0, 0], [length, 0], [length, depth], [0, depth]];

  // Xe đỗ đầu vào trong, lùi 0,15 m về phía tường.
  const cars = useMemo(() => lot.slots.flatMap((s, i) => {
    if (statuses[i] !== 'O') return [];
    const [x, z] = toWorld(s.x + Math.cos(s.heading) * 0.15, s.y + Math.sin(s.heading) * 0.15);
    return [{ x, z, rot: s.heading, color: CARS[(i * 3) % CARS.length] }];
  }), [lot, statuses]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <group position={[0, lift, 0]}>
      {raised && (
        <>
          {/* sàn bê tông + cột đỡ để thấy là tầng trên */}
          <mesh position={[0, -0.25, 0]}>
            <boxGeometry args={[length + 1, 0.4, depth + 1]} />
            <meshStandardMaterial color="#CBD5E1" />
          </mesh>
          {corners.map(([x, y]) => {
            const [wx, wz] = toWorld(x, y);
            return (
              <mesh key={`c${x}${y}`} position={[wx, -lift / 2, wz]}>
                <boxGeometry args={[0.6, lift, 0.6]} />
                <meshStandardMaterial color="#94A3B8" />
              </mesh>
            );
          })}
        </>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#4B5563" roughness={0.95} />
      </mesh>
      <Curb outline={lot.outline} toWorld={toWorld} />
      <LaneMarkings lot={lot} toWorld={toWorld} />
      <WheelStops slots={lot.slots} toWorld={toWorld} />
      <CarFleet cars={cars} />
      {!raised && <LampPosts size={size} toWorld={toWorld} skip={lot.gates} />}
      {multiStorey && <Structure lot={lot} toWorld={toWorld} parapet={raised} />}
      {!raised && <LotProps lot={lot} toWorld={toWorld} />}
      {arrows}
      {lot.slots.map((s, i) => (
        <Slot key={s.code} slot={s} status={statuses[i]}
          selected={selected === s.code} onSelect={onSelect} toWorld={toWorld} />
      ))}
      {lot.slots.map((s, i) => <SlotLabel key={`t${s.code}`} slot={s} status={statuses[i]} toWorld={toWorld} />)}
      {zoneLabels.map((l) => {
        const [wx, wz] = toWorld(l.pos.x, l.pos.y);
        return (
          <Text key={`z${l.key}`} font={MAP_FONT_800} fontSize={l.size} color="#FFFFFF" position={[wx, 0.06, wz]}
            rotation={[-Math.PI / 2, 0, 0]} anchorX={l.anchor} anchorY="middle">
            {l.text}
          </Text>
        );
      })}
      {lot.gates.map((g) => {
        const [wx, wz] = toWorld(g.x, g.y);
        const color = GATE_COLORS[g.kind];
        return (
          <group key={g.kind + g.x} position={[wx, 0, wz]}>
            <GateModel kind={g.kind} color={color} />
            <Billboard position={[0, 4.6, 0]}>
              <Text font={MAP_FONT_800} fontSize={2} color={color} outlineWidth={0.14} outlineColor="#fff">
                {g.label}
              </Text>
            </Billboard>
          </group>
        );
      })}
    </group>
  );
}

/** Nền, cảnh xung quanh và các tầng. */
function SiteScene({ size, context: baseContext, floors, selected, onSelect, multiStorey }) {
  const { length, depth } = size;
  const area = useMemo(() => districtArea(length, depth), [length, depth]);
  const context = useMemo(() => extendContext(baseContext, area), [baseContext, area]);
  const toWorld = (x, y) => [x - length / 2, depth / 2 - y];
  const span = Math.max(length, depth) * 1.4;
  const gates = floors[0]?.lot.gates || [];
  return (
    <>
      <hemisphereLight args={['#E0F2FE', '#A3B18A', 0.75]} />
      <directionalLight position={[span * 0.45, span * 0.8, span * 0.35]} intensity={1.6} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span}
        shadow-camera-far={span * 3} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[area.x1 - area.x0 + 600, area.y1 - area.y0 + 600]} />
        <meshStandardMaterial color="#B7CFA5" roughness={1} />
      </mesh>
      <Surroundings context={context} size={size} toWorld={toWorld} gates={gates} />
      <District size={size} context={context} area={area} toWorld={toWorld} />
      <Crosswalks gates={gates} context={context} depth={depth} toWorld={toWorld} />
      {context.filter((c) => c.label).map((c, i) => {
        const [wx, wz] = toWorld((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
        const w = c.x1 - c.x0;
        const h = c.y1 - c.y0;
        const vertical = h > w;
        return (
          <Text key={`lbl${i}`} font={MAP_FONT_800} fontSize={Math.min(2.4, Math.min(w, h) * 0.28)}
            color={CONTEXT_INK[c.kind]} position={[wx, 0.02, wz]}
            rotation={[-Math.PI / 2, 0, vertical ? Math.PI / 2 : 0]}>
            {c.label}
          </Text>
        );
      })}
      {floors.map((f) => (
        <FloorLayer key={f.key} lot={f.lot} size={size} lift={f.lift} raised={f.lift > 0}
          multiStorey={multiStorey} selected={selected} onSelect={onSelect} />
      ))}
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

const DEFAULT_CONTEXT = (L) => [
  { kind: 'road', label: 'ĐƯỜNG (minh hoạ)', x0: -40, x1: L + 40, y0: -12, y1: -2 },
];

export default function LotPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const initial = params.get('lot');
  const [source, setSource] = useState(
    initial in BUILDING_LAYOUTS || initial in SAMPLE_LOTS ? initial : 'BACHDANG',
  );
  const [presetKey, setPresetKey] = useState(params.get('layout') in LAYOUT_PRESETS ? params.get('layout') : 'perpendicular');
  const [dims, setDims] = useState(() => ({ ...LAYOUT_PRESETS[presetKey] }));
  const [floorView, setFloorView] = useState(params.get('floor') || '1');
  const [selected, setSelected] = useState(null);

  const isBuilding = source in BUILDING_LAYOUTS;
  const building = useMemo(() => (isBuilding ? buildBuilding(source) : null), [isBuilding, source]);
  const sampleLot = useMemo(
    () => (isBuilding ? null : generateLot({ ...SAMPLE_LOTS[source], ...dims })),
    [isBuilding, source, dims],
  );

  const size = isBuilding ? building.size : sampleLot.size;
  const sampleLength = sampleLot?.size.length;
  const context = useMemo(
    () => (isBuilding ? building.context : DEFAULT_CONTEXT(sampleLength)),
    [isBuilding, building, sampleLength],
  );
  const allFloors = isBuilding ? building.floors : [{ ...sampleLot, floor: 1 }];
  const shown = isBuilding && floorView !== 'all'
    ? allFloors.filter((f) => String(f.floor) === floorView)
    : allFloors;
  const floors = shown.map((f) => ({
    key: `f${f.floor}`,
    lot: f,
    lift: floorView === 'all' ? (f.floor - 1) * (FLOOR_HEIGHT + EXPLODE_GAP) : 0,
  }));

  const visibleSlots = shown.flatMap((f) => f.slots);
  const counts = visibleSlots.reduce((acc, s) => {
    const k = mockStatus(s.code);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  const sel = visibleSlots.find((s) => s.code === selected);

  const camDist = Math.max(size.length, size.depth * 1.6) * (floorView === 'all' ? 1.45 : 1.05);
  const choose = (v) => { setSource(v); setSelected(null); };

  return (
    <div className="lp-root">
      <style>{CSS}</style>
      <aside className="lp-panel">
        <h1>Xem thử bãi đỗ 3D</h1>
        <p className="lp-note">
          Sơ đồ minh hoạ – không phải bản vẽ thật.
          {isBuilding
            ? ' Số tầng, khu, mã ô khớp dữ liệu seed; cách xếp khu theo sơ đồ 2D hiện có; kích thước ước lượng theo ô 2,5 × 5 m.'
            : ' Kích thước ô, làn là số mặc định phổ biến (chưa đối chiếu QCVN 13:2018/BXD).'}
          {' '}Trạng thái ô là dữ liệu giả.
        </p>

        <label className="lp-field">
          <span>Bãi</span>
          <select value={source} onChange={(e) => choose(e.target.value)}>
            <optgroup label="Bãi seed chưa có 3D">
              {Object.entries(BUILDING_LAYOUTS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
            </optgroup>
            <optgroup label="Bãi mẫu tự sinh">
              {Object.entries(SAMPLE_LOTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </optgroup>
          </select>
        </label>

        {isBuilding ? (
          <>
            <p className="lp-desc">{building.note}</p>
            <div className="lp-tabs" role="tablist">
              {[['1', 'Tầng 1'], ['2', 'Tầng 2'], ['all', 'Cả 2 tầng']].map(([v, l]) => (
                <button key={v} type="button" className={floorView === v ? 'on' : ''}
                  onClick={() => { setFloorView(v); setSelected(null); }}>{l}</button>
              ))}
            </div>
          </>
        ) : (
          <>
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
          </>
        )}

        <div className="lp-stats">
          <div><b>{visibleSlots.length}</b><span>ô đỗ</span></div>
          <div><b>{shown.reduce((n, f) => n + f.zones.length, 0)}</b><span>khu</span></div>
          <div><b>{isBuilding ? `${Math.round(size.length)}×${Math.round(size.depth)}` : (sampleLot.stats.areaPerSlot ?? '–')}</b>
            <span>{isBuilding ? 'm / tầng' : 'm²/ô'}</span></div>
        </div>
        <p className="lp-flow">{shown[0].oneWay ? 'Lưu thông 1 chiều: vào cổng trái, ra cổng phải.' : 'Lưu thông 2 chiều.'}
          {isBuilding && ' Tầng 2 lên bằng ramp.'}</p>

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
        <Canvas key={`${source}-${floorView}`} shadows
          camera={{ position: [0, camDist * (floorView === 'all' ? 0.8 : 0.95), camDist * 0.7], fov: 45 }}
          onPointerMissed={() => setSelected(null)}>
          <color attach="background" args={['#CFE3F5']} />
          <fog attach="fog" args={['#CFE3F5', camDist * 1.4, camDist * 1.4 + 260]} />
          <SiteScene size={size} context={context} floors={floors} selected={selected} onSelect={setSelected}
            multiStorey={isBuilding} />
          <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.2} maxDistance={camDist * 3.2} minDistance={8}
            target={[0, floorView === 'all' ? (FLOOR_HEIGHT + EXPLODE_GAP) / 2 : 0, 0]} />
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
.lp-desc{font-size:12px;line-height:1.45;color:#475569;margin:0 0 10px}
.lp-tabs{display:flex;gap:4px;background:#f1f5f9;border-radius:10px;padding:4px;margin-bottom:12px}
.lp-tabs button{flex:1;border:0;background:transparent;border-radius:7px;padding:7px 4px;font-size:13px;color:#475569;cursor:pointer}
.lp-tabs button.on{background:#fff;color:#0f172a;font-weight:600;box-shadow:0 1px 2px rgba(15,23,42,.12)}
.lp-flow{font-size:12px;color:#334155;margin:0 0 10px}
.lp-legend{list-style:none;padding:0;margin:0 0 12px;font-size:13px}
.lp-legend li{display:flex;align-items:center;gap:8px;padding:3px 0}
.lp-legend i{width:12px;height:12px;border-radius:3px}
.lp-legend em{margin-left:auto;font-style:normal;color:#64748b}
.lp-sel{font-size:13px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;margin-bottom:12px}
.lp-back{font-size:13px;color:#2563eb;text-decoration:none}
.lp-canvas{flex:1;min-width:0}
`;
