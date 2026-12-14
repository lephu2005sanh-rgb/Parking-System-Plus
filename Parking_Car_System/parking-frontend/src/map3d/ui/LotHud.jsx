import { useMap } from '../core/MapContext';
import { FEED_TEXT } from '../lot/lotModel';
import { useCompact, useLotLoaded, useLotStats, useSelectedSlot } from '../lot/useLotData';
import { useFlow } from '../../customer/webFlow';
import { ActiveBooking, SlotBooking } from './BookingPanel';

// Panel / thẻ / toast của cấp bãi FPT (mockup Main.dc.html + Mobile.dc.html – isLot), số liệu thật.
// Đặt chỗ diễn ra ngay trên thẻ (BookingPanel + customer/bookingFlow), không chuyển trang.

const panelShadow = '0 20px 50px rgba(79,70,229,.16)';
const cardShadow = '0 24px 60px rgba(79,70,229,.20)';

function ZoneBars({ zones, wide = false }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: wide ? 12 : 10 }}>
      {zones.map((z) => (
        <div key={z.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 58, fontSize: 13, fontWeight: 800, color: z.ink }}>{z.name}</span>
          <span style={{ flex: 1, height: 8, borderRadius: 4, background: '#D5DBFA', overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${z.pct}%`, borderRadius: 4, background: z.bar }} />
          </span>
          <span style={{ width: wide ? 44 : 64, textAlign: 'right', fontSize: wide ? 12.5 : 12, fontWeight: 600, color: '#5A6690' }}>
            {z.free}/{z.total}{wide ? '' : ' trống'}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Vài ô vừa đổi trạng thái — chỉ hiện khi có, không hiện dòng "chưa có gì". */
function Feed() {
  const feed = useMap((s) => s.slotFeed);
  if (!feed.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
      <div style={{ height: 1, background: '#CBD3F7', margin: '6px 0 4px' }} />
      <div className="pk-eyebrow">VỪA THAY ĐỔI</div>
      {feed.map((e) => (
        <div key={`${e.code}-${e.at}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: FEED_TEXT[e.state].dot, flexShrink: 0 }} />
          <span style={{ flex: 1 }}><b>{e.code}</b> {FEED_TEXT[e.state].text}</span>
        </div>
      ))}
    </div>
  );
}

/** Web – panel trái: tổng trống, thanh từng zone, "Vừa cập nhật". Ẩn khi phóng to (compact). */
export function WebLotPanel() {
  const compact = useCompact();
  const { zones, free, total } = useLotStats();
  const loaded = useLotLoaded();
  if (compact) return null;
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', left: 24, top: 100, width: 270, padding: 22, borderRadius: 24, boxShadow: panelShadow }}>
      <div className="pk-eyebrow">BÃI XE ĐH FPT</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{loaded ? free : '…'}</span>
        <span style={{ fontSize: 14, color: '#5A6690' }}>/ {total} chỗ trống</span>
      </div>
      <div style={{ fontSize: 12.5, color: '#5A6690', marginTop: 4 }}>Vào Cổng 1 · ra Cổng 2</div>
      <div style={{ margin: '16px 0 10px' }}><ZoneBars zones={zones} wide /></div>
      <Feed />
    </aside>
  );
}

/** Web – thẻ phải: chưa chọn → chỗ của bạn (nếu có) hoặc hướng dẫn; đã chọn → ô + 1 dòng đường vào + đặt chỗ. */
export function WebLotCard() {
  const picked = useSelectedSlot();
  const { free } = useLotStats();
  const loaded = useLotLoaded();
  const active = useFlow((s) => s.active);
  return (
    <aside className="pk-glass pk-panel pk-scroll" style={{ position: 'absolute', right: 24, top: 100, width: 330, maxHeight: 'calc(100% - 300px)', overflowY: 'auto', padding: '20px 22px', borderRadius: 26, boxShadow: cardShadow }}>
      {!picked && active && <ActiveBooking />}
      {!picked && !active && (
        <>
          <div className="pk-eyebrow">TOÀN KHU · {loaded ? free : '…'} CHỖ TRỐNG</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, lineHeight: 1.25 }}>Chạm vào ô xanh để giữ chỗ</div>
          <div style={{ fontSize: 13.5, color: '#5A6690', marginTop: 8, lineHeight: 1.5 }}>Ô xanh có chữ <b>P</b> là chỗ trống. Vào Cổng 1, ra Cổng 2.</div>
        </>
      )}
      {picked && (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="pk-eyebrow">CHỖ BẠN CHỌN</div>
              <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>{picked.info.code}</div>
              <div style={{ fontSize: 13, color: '#5A6690', marginTop: 4 }}>Zone {picked.info.zone}</div>
            </div>
            <span style={{ padding: '7px 12px', borderRadius: 999, background: picked.info.chipBg, color: picked.info.chipInk, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{picked.info.status}</span>
          </div>
          <RouteLine info={picked.info} route={picked.route} />
          <SlotBooking info={picked.info} />
        </>
      )}
    </aside>
  );
}

/** Đường vào nói gọn một câu (đường đi chi tiết đã vẽ trên mô hình). */
function RouteLine({ info, route, mobile = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: mobile ? 0 : 12, padding: '9px 12px', borderRadius: 16, background: '#FFE9DE', fontSize: 12.5, fontWeight: 600, color: '#7C2D12' }}>
      <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#FF6B4A', color: '#FFF7ED', display: 'grid', placeItems: 'center', fontSize: 11, flexShrink: 0 }}>↑</span>
      <span>Vào Cổng 1, đi theo vạch cam khoảng <b>{route.distM} m</b> · ô ở {info.side}</span>
    </div>
  );
}

/** App – bottom sheet cấp bãi (cuộn được khi form đặt chỗ dài). */
export function MobileLotSheet() {
  const picked = useSelectedSlot();
  const { zones } = useLotStats();
  const active = useFlow((s) => s.active);
  const wrap = (children) => <div className="pk-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 11 }}>{children}</div>;
  if (!picked) {
    if (active) return wrap(<ActiveBooking mobile />);
    return wrap(
      <>
        <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>Chạm vào ô xanh để giữ chỗ</div>
        <div style={{ fontSize: 13, color: '#5A6690', lineHeight: 1.5 }}>Ô xanh có chữ <b>P</b> là chỗ trống. Vào Cổng 1, ra Cổng 2.</div>
        <div style={{ marginTop: 4 }}><ZoneBars zones={zones} /></div>
      </>,
    );
  }
  const { info, route } = picked;
  return wrap(
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }}>{info.code}</div>
          <div style={{ fontSize: 12.5, color: '#5A6690' }}>Zone {info.zone}</div>
        </div>
        <span style={{ padding: '6px 12px', borderRadius: 999, background: info.chipBg, color: info.chipInk, fontSize: 12, fontWeight: 700 }}>{info.status}</span>
      </div>
      <RouteLine info={info} route={route} mobile />
      <SlotBooking info={info} mobile />
    </>,
  );
}
