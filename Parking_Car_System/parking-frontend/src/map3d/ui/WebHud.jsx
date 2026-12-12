import { useMapApi, useMap } from '../core/MapContext';
import { availability, REGIONS } from '../model/mapModel';
import { useCity, useProvinces } from '../model/useMapData';
import { ATTRIBUTION, useLive, userInitials } from './hudText';
import { useLotToast } from '../lot/useLotToast';
import { WebLotCard, WebLotPanel } from './LotHud';
import { CompassButton, Legend, PinIcon, ProvinceRow, StatGrid, StatusChip } from './parts';

// Bản web – bố cục lấy nguyên từ mockup Main.dc.html: header nổi, panel trái 286 px, thẻ phải 320 px,
// chú giải đáy giữa, la bàn + zoom đáy phải, ghi chú nguồn đáy trái. Các khối là anh em của vùng 3D
// (không nằm trong vùng nhận cử chỉ) nên thao tác trên panel không làm xoay bản đồ.

const panelShadow = '0 20px 50px rgba(79,70,229,.16)';
const cardShadow = '0 24px 60px rgba(79,70,229,.20)';

function Header({ level }) {
  const store = useMapApi();
  const live = useLive();
  const initials = userInitials();
  const goTo = (lv) => store.getState().goTo(lv);
  return (
    <header style={{ position: 'absolute', top: 20, left: 24, right: 24, display: 'flex', alignItems: 'center', gap: 14, pointerEvents: 'none' }}>
      <div className="pk-glass" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 18px 8px 8px', borderRadius: 999, boxShadow: '0 10px 30px rgba(79,70,229,.15)', pointerEvents: 'auto' }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'linear-gradient(135deg,#6366F1,#A855F7)', display: 'grid', placeItems: 'center', color: '#F5F3FF', fontWeight: 800 }}>P</div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>ParkSmart</div>
          <nav aria-label="Vị trí" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#5A6690' }}>
            {level === 'country' && <span>Bản đồ bãi xe · Việt Nam</span>}
            {level !== 'country' && <button type="button" className="pk-crumb" onClick={() => goTo('country')}>Việt Nam</button>}
            {level !== 'country' && <span>›</span>}
            {level === 'map' && <span>TP.HCM</span>}
            {level === 'lot' && <button type="button" className="pk-crumb" onClick={() => goTo('map')}>TP.HCM</button>}
            {level === 'lot' && <span>›</span>}
            {level === 'lot' && <span>Bãi FPT HCM</span>}
          </nav>
        </div>
      </div>
      <Toast level={level} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, pointerEvents: 'auto' }}>
        <div className="pk-glass" role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, color: live.ink }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: live.dot, boxShadow: `0 0 0 4px ${live.ring}` }} />
          {live.text}
        </div>
        {initials && (
          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg,#FF9F43,#FF6B4A)', color: '#FFF7ED', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14 }}>{initials}</div>
        )}
      </div>
    </header>
  );
}

function Toast({ level }) {
  const country = useProvinces();
  const city = useCity();
  const lotToast = useLotToast();
  let warn = true;
  let body;
  if (level === 'country') {
    warn = false;
    body = <span><b>{country.free}</b> chỗ trống trên <b>{country.count}</b> tỉnh/thành</span>;
  } else if (level === 'map' && city.nearFull) {
    body = <span><b>Bãi xe {city.nearFull.short}</b> sắp đầy · còn {city.nearFull.free} chỗ</span>;
  } else if (level === 'map') {
    warn = false;
    body = <span><b>{city.free}</b> chỗ trống ở <b>{city.count}</b> bãi</span>;
  } else {
    ({ warn, body } = lotToast);
  }
  const c = warn ? ['#F59E0B', 'rgba(245,158,11,.25)', 'rgba(245,158,11,.22)'] : ['#22C55E', 'rgba(34,197,94,.25)', 'rgba(34,197,94,.18)'];
  return (
    <div className="pk-glass" aria-live="polite" style={{ margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 18px', borderRadius: 999, boxShadow: `0 10px 24px ${c[2]}`, fontSize: 13, whiteSpace: 'nowrap', pointerEvents: 'auto' }}>
      <span style={{ width: 10, height: 10, borderRadius: '50%', background: c[0], boxShadow: `0 0 0 4px ${c[1]}` }} />
      {body}
    </div>
  );
}

function CountryPanel({ sel }) {
  const store = useMapApi();
  const { list, free, total, count } = useProvinces();
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', left: 24, top: 100, bottom: 100, width: 286, padding: '22px 14px 12px', borderRadius: 24, boxShadow: panelShadow, display: 'flex', flexDirection: 'column' }}>
      <div className="pk-eyebrow" style={{ padding: '0 8px' }}>TOÀN QUỐC · {count} TỈNH/THÀNH</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8, padding: '0 8px' }}>
        <span style={{ fontSize: 36, fontWeight: 800, lineHeight: 1 }}>{free}</span>
        <span style={{ fontSize: 13.5, color: '#5A6690' }}>/ {total} chỗ trống</span>
      </div>
      <div className="pk-scroll" style={{ flex: 1, minHeight: 0, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {REGIONS.map((r) => (
          <div key={r.key} style={{ display: 'contents' }}>
            <div className="pk-region" style={{ margin: '10px 8px 4px' }}>{r.label}</div>
            {list.map((p, i) => p.region === r.key && (
              <ProvinceRow key={p.name} p={p} on={i === sel} onPick={() => store.getState().select(i, { x: p.x, y: p.y })} />
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

function CityPanel({ sel }) {
  const store = useMapApi();
  const { lots, free, total, count } = useCity();
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', left: 24, top: 100, width: 286, padding: '22px 18px', borderRadius: 24, boxShadow: panelShadow }}>
      <div className="pk-eyebrow" style={{ padding: '0 4px' }}>BÃI ĐANG HOẠT ĐỘNG · {count}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8, padding: '0 4px' }}>
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{free}</span>
        <span style={{ fontSize: 14, color: '#5A6690' }}>/ {total} chỗ trống</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 14 }}>
        {lots.map((l, i) => <LotRow key={l.id} l={l} on={i === sel} onPick={() => store.getState().select(i, { x: l.x, y: l.y })} />)}
        {!lots.length && <div style={{ padding: 10, fontSize: 13, color: '#5A6690' }}>Đang tải danh sách bãi…</div>}
      </div>
    </aside>
  );
}

function LotRow({ l, on, onPick }) {
  const pct = l.total ? Math.round((l.free / l.total) * 100) : 0;
  const color = availability(l.free, l.total).dot;
  return (
    <button type="button" className="pk-row pk-btn" aria-label={`${l.name}, ${l.free} trên ${l.total} chỗ trống`} onClick={onPick} style={{ padding: 10, borderRadius: 16, background: on ? '#DDE4FF' : 'transparent', color: '#1F2A55' }}>
      <span style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 11, background: color, color: '#F0FDF4', display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 800 }}>{l.free}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 800 }}>{l.short}</span>
        <span style={{ display: 'block', marginTop: 4, height: 6, borderRadius: 3, background: '#D5DBFA', overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: color }} />
        </span>
      </span>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#5A6690' }}>{l.free}/{l.total}</span>
    </button>
  );
}

function CountryCard({ sel }) {
  const store = useMapApi();
  const { list } = useProvinces();
  const cc = list[sel];
  const hcm = list.find((p) => p.city);
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', right: 24, top: 100, width: 320, padding: '20px 22px', borderRadius: 26, boxShadow: cardShadow }}>
      {!cc && (
        <>
          <div className="pk-eyebrow">CHỌN TỈNH / THÀNH</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, lineHeight: 1.25 }}>Chạm vào một tỉnh trên bản đồ</div>
          <div style={{ fontSize: 13.5, color: '#5A6690', marginTop: 8, lineHeight: 1.5 }}>
            Con số là chỗ trống trực tiếp. <b style={{ color: '#C2410C' }}>TP.HCM</b> có {hcm?.lotCount ?? 0} bãi với bản đồ chi tiết; các tỉnh khác đang có 1 bãi mẫu.
          </div>
        </>
      )}
      {cc && (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div className="pk-eyebrow">TỈNH / THÀNH ĐÃ CHỌN</div>
              <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1, marginTop: 6 }}>{cc.name}</div>
              <div style={{ fontSize: 13, color: '#5A6690', marginTop: 4 }}>{cc.lotName}</div>
            </div>
            <StatusChip item={cc} />
          </div>
          <StatGrid free={cc.free} total={cc.total} hours={cc.hours} price={cc.price} />
          {cc.city && (
            <button type="button" className="pk-cta pk-btn" style={{ marginTop: 14 }} onClick={() => store.getState().enter(sel, { x: cc.x, y: cc.y })}>
              Xem {cc.lotCount} bãi ở TP.HCM
            </button>
          )}
          {cc.mock && (
            <div className="pk-note" style={{ marginTop: 14, padding: '12px 14px' }}><b>Bãi mẫu.</b> Chưa có bản đồ và mô hình chi tiết, sẽ mở rộng khi bãi được số hóa.</div>
          )}
        </>
      )}
    </aside>
  );
}

function CityCard({ sel }) {
  const store = useMapApi();
  const { lots } = useCity();
  const m = lots[sel];
  const av = m ? availability(m.free, m.total) : null;
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', right: 24, top: 100, width: 320, padding: '20px 22px', borderRadius: 26, boxShadow: cardShadow }}>
      {!m && (
        <>
          <div className="pk-eyebrow">CHỌN BÃI XE</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, lineHeight: 1.25 }}>Chạm vào một bãi trên bản đồ</div>
          <div style={{ fontSize: 13.5, color: '#5A6690', marginTop: 8, lineHeight: 1.5 }}>
            Mỗi khối là một bãi đang hoạt động, con số là chỗ trống cập nhật trực tiếp. Chọn bãi để xem chi tiết, rồi vào mô hình 3D để chọn ô.
          </div>
        </>
      )}
      {m && (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="pk-eyebrow">BÃI ĐÃ CHỌN</div>
              <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1, marginTop: 6 }}>{m.short}</div>
              <div style={{ fontSize: 13, color: '#5A6690', marginTop: 4, lineHeight: 1.4 }}>{m.addr}</div>
            </div>
            <StatusChip item={av} />
          </div>
          <StatGrid free={m.free} total={m.total} hours={m.hours} price={m.price} />
          <div style={{ marginTop: 12, fontSize: 13, color: '#4B5583' }}>{m.kind}</div>
          {m.twin && (
            <button type="button" className="pk-cta pk-btn" style={{ marginTop: 14 }} onClick={() => store.getState().enter(sel, { x: m.x, y: m.y })}>
              Vào bãi · chọn ô trên 3D
            </button>
          )}
          {!m.twin && (
            <div className="pk-note" style={{ marginTop: 14, padding: '12px 14px' }}><b>Mô hình 3D đang được dựng.</b> Bãi này vẫn đặt chỗ được theo sơ đồ 2D hiện có.</div>
          )}
        </>
      )}
    </aside>
  );
}

function ZoomControls() {
  const store = useMapApi();
  const zoom = useMap((s) => s.view.zoom);
  const btn = { width: 42, height: 42, border: 'none', borderRadius: '50%', background: 'transparent', color: '#4F46E5', fontSize: 22, fontWeight: 700 };
  return (
    <div style={{ position: 'absolute', right: 24, bottom: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <CompassButton />
      <div className="pk-glass" style={{ display: 'flex', flexDirection: 'column', borderRadius: 999, padding: 4, boxShadow: '0 10px 24px rgba(79,70,229,.18)' }}>
        <button type="button" aria-label="Phóng to" className="pk-btn" style={btn} onClick={() => store.getState().zoomIn()}>+</button>
        <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#5A6690' }}>{Math.round(zoom * 100)}%</div>
        <button type="button" aria-label="Thu nhỏ" className="pk-btn" style={btn} onClick={() => store.getState().zoomOut()}>−</button>
      </div>
    </div>
  );
}

export default function WebHud() {
  const level = useMap((s) => s.level);
  const sel = useMap((s) => s.sel[s.level]);
  return (
    <>
      <Header level={level} />
      {level === 'country' && <CountryPanel sel={sel} />}
      {level === 'map' && <CityPanel sel={sel} />}
      {level === 'country' && <CountryCard sel={sel} />}
      {level === 'map' && <CityCard sel={sel} />}
      {level === 'lot' && <WebLotPanel />}
      {level === 'lot' && <WebLotCard />}
      <div className="pk-glass" style={{ position: 'absolute', left: 24, bottom: 24, width: 236, padding: '10px 14px', borderRadius: 18, fontSize: 11.5, lineHeight: 1.45, color: '#4B5583', boxShadow: '0 10px 24px rgba(79,70,229,.12)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#1F2A55' }}><PinIcon />Khu vực xung quanh</div>
        <div>{ATTRIBUTION[level]}</div>
      </div>
      <ZoomControls />
      <div className="pk-glass" style={{ position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 16, padding: '12px 20px', borderRadius: 999, boxShadow: '0 12px 30px rgba(79,70,229,.15)', whiteSpace: 'nowrap', fontSize: 12.5, fontWeight: 600 }}>
        <Legend level={level} />
      </div>
    </>
  );
}
