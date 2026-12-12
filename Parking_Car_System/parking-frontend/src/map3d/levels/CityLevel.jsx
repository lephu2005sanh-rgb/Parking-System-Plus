import { useMapApi, useMap } from '../core/MapContext';
import SvgGround from '../ground/SvgGround';
import Billboard from '../markers/Billboard';
import Marker3D from '../markers/Marker3D';
import PulseDriver from '../markers/PulseDriver';
import { availability } from '../model/mapModel';
import { useLots } from '../model/useMapData';

// Cấp TP.HCM: mỗi bãi một khối 68×68 chữ "P", màu theo mức trống, số liệu trực tiếp từ API + STOMP.
// Màu/kích thước lấy nguyên từ mockup (Main.dc.html – lots).

function useCitySelection() {
  const store = useMapApi();
  const sel = useMap((s) => s.sel.map);
  const pick = (i, l) => store.getState().select(i, { x: l.x, y: l.y });
  return { sel, pick, store };
}

export function CityScene() {
  const lots = useLots();
  const { sel, pick } = useCitySelection();
  return (
    <>
      <SvgGround source="map" />
      {lots.length > 0 && <PulseDriver />}
      {lots.map((l, i) => {
        const on = i === sel;
        const av = availability(l.free, l.total);
        return (
          <Marker3D
            key={l.id}
            label={l.name}
            x={l.x}
            y={l.y}
            size={68}
            h={l.h}
            radius={10}
            border={4}
            letter="P"
            letterSize={28}
            top={on ? '#6366F1' : av.dot}
            ring={on ? '#C7D2FE' : '#EEF2FF'}
            side={on ? '#4F46E5' : 'rgba(99,102,241,.55)'}
            side2={on ? '#4338CA' : 'rgba(79,70,229,.6)'}
            halo={on ? 'rgba(99,102,241,.30)' : av.halo}
            haloSize={128}
            onPick={() => pick(i, l)}
          />
        );
      })}
    </>
  );
}

export function CityPills() {
  const lots = useLots();
  const { sel, pick, store } = useCitySelection();
  return lots.map((l, i) => {
    const on = i === sel;
    const av = availability(l.free, l.total);
    return (
      <Billboard key={l.id} x={l.x} y={l.y} z={l.h + 34}>
        <button
          type="button"
          className="pk-pill"
          aria-label={`${l.name}, ${l.free} trên ${l.total} chỗ trống, ${av.status}`}
          onClick={() => { if (!store.getState().justDragged) pick(i, l); }}
          style={{
            gap: 8,
            padding: '6px 14px 6px 6px',
            border: `2px solid ${on ? '#A5B4FC' : '#C7D2FE'}`,
            background: on ? 'linear-gradient(135deg,#6366F1,#A855F7)' : 'rgba(238,242,255,.96)',
            color: on ? '#F5F3FF' : '#1F2A55',
            boxShadow: '0 8px 20px rgba(31,42,85,.22)',
          }}
        >
          <span className="pk-badge" style={{ minWidth: 26, height: 26, padding: '0 6px', background: av.dot, fontSize: 12 }}>{l.free}</span>
          <span style={{ textAlign: 'left' }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 800, lineHeight: 1.15 }}>{l.short}</span>
            <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, opacity: 0.8 }}>{l.free}/{l.total} trống</span>
          </span>
        </button>
      </Billboard>
    );
  });
}
