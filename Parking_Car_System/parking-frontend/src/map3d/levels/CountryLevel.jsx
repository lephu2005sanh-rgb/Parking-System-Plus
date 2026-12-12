import { useMapApi, useMap } from '../core/MapContext';
import SvgGround from '../ground/SvgGround';
import Billboard from '../markers/Billboard';
import Marker3D from '../markers/Marker3D';
import PulseDriver from '../markers/PulseDriver';
import { useProvinces } from '../model/useMapData';

// Cấp Toàn quốc: 34 tỉnh/thành, mỗi tỉnh một khối 30×30 (TP.HCM cao hơn, màu cam = có bản đồ chi tiết).
// Màu/kích thước lấy nguyên từ mockup (Main.dc.html – provs).

function useCountrySelection() {
  const store = useMapApi();
  const sel = useMap((s) => s.sel.country);
  const pick = (i, p) => store.getState().select(i, { x: p.x, y: p.y });
  return { sel, pick, store };
}

export function CountryScene() {
  const { list } = useProvinces();
  const { sel, pick } = useCountrySelection();
  return (
    <>
      <SvgGround source="country" />
      <PulseDriver />
      {list.map((p, i) => {
        const on = i === sel;
        return (
          <Marker3D
            key={p.name}
            label={p.name}
            x={p.x}
            y={p.y}
            size={30}
            h={p.city ? 34 : 12}
            radius={6}
            border={2.5}
            top={on ? '#6366F1' : p.city ? '#FF6B4A' : p.dot}
            ring={on ? '#C7D2FE' : '#EEF2FF'}
            side={on ? '#4F46E5' : p.city ? '#E8553A' : 'rgba(99,102,241,.5)'}
            side2={on ? '#4338CA' : p.city ? '#C2410C' : 'rgba(79,70,229,.55)'}
            halo={on ? 'rgba(99,102,241,.32)' : p.city ? 'rgba(255,107,74,.26)' : null}
            haloSize={p.city ? 110 : 70}
            onPick={() => pick(i, p)}
          />
        );
      })}
    </>
  );
}

export function CountryPills() {
  const { list } = useProvinces();
  const { sel, pick, store } = useCountrySelection();
  return list.map((p, i) => {
    const on = i === sel;
    const named = on || p.city;
    return (
      <Billboard key={p.name} x={p.x} y={p.y} z={p.city ? 52 : 26}>
        <button
          type="button"
          className="pk-pill"
          aria-label={`${p.name}, ${p.free} trên ${p.total} chỗ trống`}
          onClick={() => { if (!store.getState().justDragged) pick(i, p); }}
          style={{
            gap: 6,
            padding: named ? '4px 10px 4px 4px' : 3,
            border: `2px solid ${on ? '#A5B4FC' : p.city ? '#FFD3C2' : '#C7D2FE'}`,
            background: on ? 'linear-gradient(135deg,#6366F1,#A855F7)' : p.city ? 'linear-gradient(135deg,#FF9F43,#FF6B4A)' : 'rgba(238,242,255,.96)',
            color: on || p.city ? '#FFF7ED' : '#1F2A55',
            boxShadow: '0 6px 16px rgba(31,42,85,.2)',
          }}
        >
          <span className="pk-badge" style={{ minWidth: 22, height: 22, padding: '0 5px', background: p.dot, fontSize: 11 }}>
            {p.city ? `${p.lotCount} bãi` : p.free}
          </span>
          {named && <span style={{ fontSize: 12.5, fontWeight: 800, paddingRight: 4 }}>{p.short}</span>}
        </button>
      </Billboard>
    );
  });
}
