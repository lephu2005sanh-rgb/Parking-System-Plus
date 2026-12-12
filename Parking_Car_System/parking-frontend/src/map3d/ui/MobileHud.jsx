import { useMapApi, useMap } from '../core/MapContext';
import { availability, REGIONS } from '../model/mapModel';
import { useCity, useProvinces } from '../model/useMapData';
import { useLive, userInitials } from './hudText';
import { MobileLotSheet } from './LotHud';
import { BackIcon, CompassButton, ProvinceRow, StatGrid, StatusChip } from './parts';

// Bản app – bố cục lấy nguyên từ mockup Mobile.dc.html: header 64 px (nút ←, tiêu đề 3 dòng, avatar),
// vùng 3D cao 430 px (nút la bàn + gợi ý thao tác nằm trong vùng), bottom sheet kính mờ phía dưới.

const line = (color, dotStyle) => ({ dot: <span style={{ width: 7, height: 7, flexShrink: 0, ...dotStyle }} />, color });

export function MobileHeader() {
  const store = useMapApi();
  const level = useMap((s) => s.level);
  const country = useProvinces();
  const city = useCity();
  const live = useLive();
  const initials = userInitials();
  const twin = city.lots.find((l) => l.twin);
  const hcm = country.list.find((p) => p.city);

  let title, sub, note;
  if (level === 'country') {
    title = 'Bãi xe toàn quốc';
    sub = `${country.free} chỗ trống · ${country.count} tỉnh/thành`;
    note = { ...line('#9A3412', { borderRadius: 2, background: '#FF6B4A' }), text: `TP.HCM có bản đồ chi tiết ${hcm?.lotCount ?? 0} bãi` };
  } else if (level === 'map') {
    title = 'Bãi xe TP.HCM';
    sub = `${city.free} chỗ trống · ${city.count} bãi · trực tiếp`;
    note = city.nearFull
      ? { ...line('#92400E', { borderRadius: '50%', background: '#F59E0B' }), text: `${city.nearFull.short} sắp đầy · còn ${city.nearFull.free} chỗ` }
      : { ...line(live.ink, { borderRadius: '50%', background: live.dot }), text: live.text };
  } else {
    title = 'Bãi xe ĐH FPT HCM';
    sub = twin ? `${twin.free} / ${twin.total} chỗ trống · trực tiếp` : 'Đang tải…';
    note = { ...line(live.ink, { borderRadius: '50%', background: live.dot }), text: live.text };
  }

  return (
    <header style={{ height: 64, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', position: 'relative', zIndex: 2 }}>
      <button
        type="button"
        aria-label="Quay lại"
        onClick={() => store.getState().headBack()}
        style={{ width: 44, height: 44, border: 'none', borderRadius: '50%', background: 'rgba(238,242,255,.85)', color: '#4F46E5', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
      >
        <BackIcon />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 16 }}>{title}</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#15803D', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22C55E' }} />{sub}
        </div>
        <div style={{ fontSize: 11, fontWeight: 600, color: note.color, display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {note.dot}{note.text}
        </div>
      </div>
      {initials && (
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'linear-gradient(135deg,#FF9F43,#FF6B4A)', color: '#FFF7ED', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13 }}>{initials}</div>
      )}
    </header>
  );
}

const HINT = {
  country: 'Vuốt xoay · chạm tỉnh để xem',
  map: 'Chạm bãi · thu nhỏ hết về toàn quốc',
  lot: 'Chạm ô · chạm trống để về · thu nhỏ hết ra bản đồ',
};

/** Nút trong vùng 3D (la bàn đáy phải, gợi ý thao tác đáy trái). */
export function MobileInSection() {
  const level = useMap((s) => s.level);
  return (
    <>
      <div style={{ position: 'absolute', right: 10, bottom: 10, pointerEvents: 'auto' }}>
        <CompassButton size={46} iconSize={36} className="pk-glass" shadow="0 6px 16px rgba(79,70,229,.18)" />
      </div>
      <div className="pk-glass" style={{ position: 'absolute', left: 10, bottom: 10, padding: '5px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 600, color: '#4B5583' }}>
        {HINT[level]}
      </div>
    </>
  );
}

function CountrySheet({ sel }) {
  const store = useMapApi();
  const { list } = useProvinces();
  const cc = list[sel];
  if (!cc) {
    return (
      <>
        <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>Chọn tỉnh / thành</div>
        <div className="pk-scroll" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 2, margin: '0 -4px' }}>
          {REGIONS.map((r) => (
            <div key={r.key} style={{ display: 'contents' }}>
              <div className="pk-region" style={{ margin: '8px 4px 2px' }}>{r.label}</div>
              {list.map((p, i) => p.region === r.key && (
                <ProvinceRow key={p.name} compact p={p} on={false} onPick={() => store.getState().select(i, { x: p.x, y: p.y })} />
              ))}
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>{cc.name}</div>
          <div style={{ fontSize: 12.5, color: '#5A6690' }}>{cc.lotName}</div>
        </div>
        <StatusChip item={cc} compact />
      </div>
      <StatGrid compact free={cc.free} total={cc.total} hours={cc.hours} price={cc.price} />
      {cc.city && (
        <button type="button" className="pk-cta" style={{ boxShadow: '0 10px 24px rgba(99,102,241,.4)' }} onClick={() => store.getState().enter(sel, { x: cc.x, y: cc.y })}>
          Xem {cc.lotCount} bãi ở TP.HCM
        </button>
      )}
      {cc.mock && <div className="pk-note" style={{ padding: '11px 13px', borderRadius: 16 }}><b>Bãi mẫu.</b> Chưa có bản đồ và mô hình chi tiết, sẽ mở rộng khi bãi được số hóa.</div>}
    </>
  );
}

function CitySheet({ sel }) {
  const store = useMapApi();
  const { lots } = useCity();
  const m = lots[sel];
  if (!m) {
    return (
      <>
        <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>Chọn bãi xe</div>
        <div className="pk-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 4, minHeight: 0 }}>
          {lots.map((l, i) => (
            <button key={l.id} type="button" className="pk-row" aria-label={`${l.name}, ${l.free} trên ${l.total} chỗ trống`} onClick={() => store.getState().select(i, { x: l.x, y: l.y })} style={{ padding: 8, borderRadius: 16, background: 'transparent', color: '#1F2A55' }}>
              <span style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 12, background: availability(l.free, l.total).dot, color: '#F0FDF4', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800 }}>{l.free}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800 }}>{l.short}</span>
                <span style={{ display: 'block', fontSize: 11.5, color: '#5A6690', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.addr}</span>
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#5A6690' }}>{l.free}/{l.total}</span>
            </button>
          ))}
          {!lots.length && <div style={{ padding: 8, fontSize: 13, color: '#5A6690' }}>Đang tải danh sách bãi…</div>}
        </div>
      </>
    );
  }
  const av = availability(m.free, m.total);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>{m.short}</div>
          <div style={{ fontSize: 12.5, color: '#5A6690', lineHeight: 1.4 }}>{m.addr}</div>
        </div>
        <StatusChip item={av} compact />
      </div>
      <StatGrid compact free={m.free} total={m.total} hours={m.hours} price={m.price} />
      <div style={{ fontSize: 12.5, color: '#4B5583' }}>{m.kind}</div>
      {m.twin && (
        <button type="button" className="pk-cta" style={{ boxShadow: '0 10px 24px rgba(99,102,241,.4)' }} onClick={() => store.getState().enter(sel, { x: m.x, y: m.y })}>
          Vào bãi · chọn ô trên 3D
        </button>
      )}
      {!m.twin && <div className="pk-note" style={{ padding: '11px 13px', borderRadius: 16 }}><b>Mô hình 3D đang được dựng.</b> Bãi này vẫn đặt chỗ được theo sơ đồ 2D hiện có.</div>}
    </>
  );
}

export function MobileSheet() {
  const level = useMap((s) => s.level);
  const sel = useMap((s) => s.sel[s.level]);
  return (
    <div className="pk-glass" style={{ flex: 1, minHeight: 0, overflow: 'hidden', margin: '0 10px 10px', borderRadius: 28, padding: '10px 18px 16px', display: 'flex', flexDirection: 'column', gap: 11, boxShadow: '0 -10px 40px rgba(79,70,229,.18)' }}>
      <div style={{ width: 44, height: 5, borderRadius: 3, background: '#C7D2FE', alignSelf: 'center', flexShrink: 0 }} />
      {level === 'country' && <CountrySheet sel={sel} />}
      {level === 'map' && <CitySheet sel={sel} />}
      {level === 'lot' && <MobileLotSheet />}
    </div>
  );
}
