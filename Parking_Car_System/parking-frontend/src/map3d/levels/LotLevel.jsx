import { useCallback } from 'react';
import { useMapApi, useMap } from '../core/MapContext';
import Billboard from '../markers/Billboard';
import LotGround from '../lot/LotGround';
import LotScenery from '../lot/LotScenery';
import { GATE_POLE, GATES, LOBBY, LOBBY_POLE } from '../lot/lotLayout';
import LotRoute, { PIN_TOP } from '../lot/LotRoute';
import SlotField from '../lot/SlotField';
import { useLotContext, useShowContext } from '../lot/useLotContext';
import { TWIN_SLOTS, useLotStats, useSelectedSlot, useSlotStates } from '../lot/useLotData';

// Cấp bãi FPT HCM (FRS-20, FRS-30 mục 5–7): mặt bằng + khu xung quanh, 134 ô với trạng thái trực tiếp,
// chạm ô → camera bay tới, hiện đường dẫn từ Cổng 1; chạm lại ô / chạm chỗ trống → về toàn khu.

export function LotScene() {
  const store = useMapApi();
  const states = useSlotStates();
  const picked = useSelectedSlot();
  const onPick = useCallback((i) => {
    const s = TWIN_SLOTS[i];
    if (s) store.getState().select(i, { x: s.cx, y: s.cy });
  }, [store]);
  return (
    <>
      <LotGround />
      <LotScenery />
      <SlotField slots={TWIN_SLOTS} states={states} onPick={onPick} />
      {picked && <LotRoute route={picked.route} pin={[picked.slot.cx, picked.slot.cy]} />}
    </>
  );
}

function GatePill({ x, y, ink, bg, dot, arrow, text }) {
  return (
    <Billboard x={x} y={y} z={GATE_POLE}>
      <div className="pk-pill" style={{ gap: 6, padding: '5px 12px 5px 6px', border: 'none', background: bg, color: ink, fontSize: 13, boxShadow: '0 8px 20px rgba(31,42,85,.22)', cursor: 'default' }}>
        <span style={{ width: 22, height: 22, borderRadius: '50%', background: dot, color: '#FFF7ED', display: 'grid', placeItems: 'center', fontSize: 12 }}>{arrow}</span>
        {text}
      </div>
    </Billboard>
  );
}

/** Tên địa điểm xung quanh (OSM) như nhãn trên bản đồ – chỉ hiện cùng khu xung quanh. */
function PlaceLabels() {
  const ctx = useLotContext();
  const show = useShowContext();
  if (!ctx || !show) return null;
  return ctx.labels.map((l) => (
    <Billboard key={l.name} x={l.x} y={l.y} z={l.z}>
      <div className="pk-pill" style={{ padding: '4px 10px', border: 'none', background: 'rgba(238,242,255,.9)', color: '#4B5583', fontSize: 12, boxShadow: '0 6px 14px rgba(31,42,85,.14)', cursor: 'default' }}>
        {l.name.replace(/\s*\(.*\)\s*$/, '')}
      </div>
    </Billboard>
  ));
}

export function LotPills() {
  const picked = useSelectedSlot();
  return (
    <>
      <PlaceLabels />
      <GatePill x={GATES[0].pole[0]} y={GATES[0].pole[1]} bg="#FF6B4A" ink="#FFF7ED" dot="#C2410C" arrow="↑" text="Cổng 1 · Vào" />
      <GatePill x={GATES[1].pole[0]} y={GATES[1].pole[1]} bg="#EEF2FF" ink="#1F2A55" dot="#6366F1" arrow="↓" text="Cổng 2 · Ra" />
      <Billboard x={LOBBY.x} y={LOBBY.y} z={LOBBY_POLE}>
        <div className="pk-pill" style={{ padding: '5px 12px', border: 'none', background: '#EDE9FE', color: '#4C1D95', fontSize: 12.5, boxShadow: '0 8px 20px rgba(31,42,85,.18)', cursor: 'default' }}>
          Sảnh chính ĐH FPT
        </div>
      </Billboard>
      {picked && (
        <Billboard x={picked.slot.cx} y={picked.slot.cy} z={PIN_TOP}>
          <div className="pk-pin">
            <div style={{ fontSize: 15, fontWeight: 800 }}>{picked.info.code}</div>
            <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.92 }}>Cách cổng {picked.route.distM} m</div>
          </div>
        </Billboard>
      )}
    </>
  );
}

/** App: số chỗ trống từng zone ở góc trên trái vùng 3D (mockup Mobile – isLot). */
export function LotZoneChips() {
  const { zones } = useLotStats();
  const level = useMap((s) => s.level);
  if (level !== 'lot') return null;
  return (
    <div style={{ position: 'absolute', left: 10, top: 10, display: 'flex', gap: 6, pointerEvents: 'none' }}>
      {zones.map((z) => (
        <span key={z.key} className="pk-glass" style={{ padding: '5px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800, color: z.ink }}>
          {z.name} <span style={{ color: '#15803D' }}>{z.free}</span><span style={{ color: '#5A6690', fontWeight: 600 }}>/{z.total}</span>
        </span>
      ))}
    </div>
  );
}
