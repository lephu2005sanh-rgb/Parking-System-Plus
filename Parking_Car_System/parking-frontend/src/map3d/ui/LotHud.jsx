import { useNavigate } from 'react-router-dom';
import { useMap } from '../core/MapContext';
import { FEED_TEXT } from '../lot/lotModel';
import { useCompact, useLotLoaded, useLotStats, useSelectedSlot, useTwinLot } from '../lot/useLotData';

// Panel / thẻ / toast của cấp bãi FPT (mockup Main.dc.html + Mobile.dc.html – isLot), số liệu thật.
// Nút hành động: giữ chỗ 5 phút (FRS-22) chưa có ở backend → dẫn sang trang đặt chỗ hiện có, chọn sẵn ô.

const DEPOSIT = '15.000đ';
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

function Feed() {
  const feed = useMap((s) => s.slotFeed);
  if (!feed.length) return <div style={{ fontSize: 13, color: '#5A6690' }}>Chưa có thay đổi nào từ khi mở bãi.</div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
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
      <div className="pk-eyebrow">BÃI XE ĐH FPT · VIỀN KHUÔN VIÊN</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{loaded ? free : '…'}</span>
        <span style={{ fontSize: 14, color: '#5A6690' }}>/ {total} chỗ trống</span>
      </div>
      <div style={{ fontSize: 12, color: '#5A6690', marginTop: 4 }}>Làn một chiều · ô chéo 60° · Cổng 1 vào → Cổng 2 ra</div>
      <div style={{ marginTop: 16 }}><ZoneBars zones={zones} wide /></div>
      <div style={{ height: 1, background: '#CBD3F7', margin: '16px 0 14px' }} />
      <div className="pk-eyebrow" style={{ marginBottom: 12 }}>VỪA CẬP NHẬT</div>
      <Feed />
    </aside>
  );
}

function useBook() {
  const navigate = useNavigate();
  const twin = useTwinLot();
  const zoneOf = useMap((s) => s.lotSlots?.byCode);
  return (info) => navigate('/driver/booking', {
    state: { buildingName: twin?.name ?? '', zoneName: zoneOf?.[info.code]?.zone ?? info.zone, slotCode: info.code },
  });
}

function BookButton({ info, mobile = false }) {
  const book = useBook();
  const disabled = !info.free;
  return (
    <button
      type="button"
      className={mobile ? 'pk-cta' : 'pk-cta pk-btn'}
      disabled={disabled}
      onClick={() => book(info)}
      style={{ marginTop: mobile ? 0 : 14, boxShadow: mobile ? '0 10px 24px rgba(99,102,241,.4)' : undefined, opacity: disabled ? 0.55 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}
    >
      {disabled ? `Ô ${info.status.toLowerCase()} · chọn ô khác` : 'Đặt chỗ này'}
    </button>
  );
}

function StatCells({ distM, price, compact = false }) {
  const cell = { padding: compact ? '9px 10px' : 10, borderRadius: compact ? 14 : 16 };
  const label = { fontSize: compact ? 10.5 : 11, fontWeight: 600 };
  const value = { fontSize: compact ? 14 : 15, fontWeight: 800, marginTop: compact ? 0 : 3 };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: compact ? 0 : 16 }}>
      <div style={{ ...cell, background: '#DDE4FF' }}><div style={{ ...label, color: '#5A6690' }}>Từ Cổng 1</div><div style={value}>≈ {distM} m</div></div>
      <div style={{ ...cell, background: '#FFE4D6' }}><div style={{ ...label, color: '#8A4A2F' }}>Giá</div><div style={value}>{price && price !== '—' ? `${price}/h` : '—'}</div></div>
      <div style={{ ...cell, background: '#D7F5E3' }}><div style={{ ...label, color: '#2F6B47' }}>Cọc</div><div style={value}>{DEPOSIT}</div></div>
    </div>
  );
}

const stepDot = (bg, n, size = 22) => (
  <span style={{ width: size, height: size, borderRadius: '50%', background: bg, color: '#FFF7ED', fontSize: size > 20 ? 11 : 10, fontWeight: 800, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{n}</span>
);

/** Web – thẻ phải: hướng dẫn khi chưa chọn; chi tiết ô + đường vào + nút khi đã chọn (rút gọn khi compact). */
export function WebLotCard() {
  const compact = useCompact();
  const picked = useSelectedSlot();
  const { free } = useLotStats();
  const loaded = useLotLoaded();
  const twin = useTwinLot();
  return (
    <aside className="pk-glass pk-panel" style={{ position: 'absolute', right: 24, top: 100, width: 320, padding: '20px 22px', borderRadius: 26, boxShadow: cardShadow }}>
      {!picked && (
        <>
          <div className="pk-eyebrow">TOÀN KHU · {loaded ? free : '…'} CHỖ TRỐNG</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, lineHeight: 1.25 }}>Chạm vào một ô trên mô hình để chọn chỗ</div>
          <div style={{ fontSize: 13.5, color: '#5A6690', marginTop: 8, lineHeight: 1.5 }}>
            Ô xanh có chữ <b>P</b> là chỗ trống. Chọn xong sẽ hiện đường đi từ Cổng 1, khoảng cách và giá. Muốn về toàn khu: <b>chạm vào chỗ trống</b> trên mô hình hoặc <b>chạm lại ô</b> đang chọn.
          </div>
        </>
      )}
      {picked && (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="pk-eyebrow">CHỖ BẠN CHỌN</div>
              <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>{picked.info.code}</div>
              <div style={{ fontSize: 13, color: '#5A6690', marginTop: 4 }}>Zone {picked.info.zone} · {picked.info.edge} · {picked.info.kind}</div>
            </div>
            <span style={{ padding: '7px 12px', borderRadius: 999, background: picked.info.chipBg, color: picked.info.chipInk, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{picked.info.status}</span>
          </div>
          {!compact && (
            <>
              <StatCells distM={picked.route.distM} price={twin?.price} />
              <div className="pk-eyebrow" style={{ marginTop: 16 }}>ĐƯỜNG VÀO</div>
              <ol style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>{stepDot('#FF6B4A', 1)}<span>Vào <b>Cổng 1</b> từ đường D1, theo làn một chiều đi thẳng <b>≈ {picked.route.runA} m</b></span></li>
                <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>{stepDot('#FF9F43', 2)}<span>{picked.route.step2}</span></li>
                <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>{stepDot('#6366F1', 3)}<span>Ô <b>{picked.info.code}</b> nằm <b>{picked.info.side}</b> làn ({picked.info.fence}), <b>tiến thẳng vào ô chéo</b>; ra bằng <b>Cổng 2</b></span></li>
              </ol>
            </>
          )}
          {compact && (
            <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: 14, background: '#FFE9DE', color: '#7C2D12', fontSize: 12.5, fontWeight: 700 }}>
              ≈ {picked.route.distM} m từ Cổng 1 · {picked.info.side} · ô chéo
            </div>
          )}
          <BookButton info={picked.info} />
        </>
      )}
    </aside>
  );
}

/** App – bottom sheet cấp bãi. */
export function MobileLotSheet() {
  const picked = useSelectedSlot();
  const { zones } = useLotStats();
  const twin = useTwinLot();
  if (!picked) {
    return (
      <>
        <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>Chạm vào một ô để chọn chỗ</div>
        <div style={{ fontSize: 13, color: '#5A6690', lineHeight: 1.5 }}>Ô xanh có chữ <b>P</b> là chỗ trống. Vào Cổng 1, ra Cổng 2.</div>
        <div style={{ marginTop: 4 }}><ZoneBars zones={zones} /></div>
      </>
    );
  }
  const { info, route } = picked;
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }}>{info.code}</div>
          <div style={{ fontSize: 12.5, color: '#5A6690' }}>Zone {info.zone} · {info.edge} · {info.kind}</div>
        </div>
        <span style={{ padding: '6px 12px', borderRadius: 999, background: info.chipBg, color: info.chipInk, fontSize: 12, fontWeight: 700 }}>{info.status}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '9px 11px', borderRadius: 16, background: '#FFE9DE', fontSize: 12, fontWeight: 600, color: '#7C2D12', flexWrap: 'wrap' }}>
        {stepDot('#FF6B4A', 1, 18)}Cổng 1 · {route.runA} m
        <span style={{ color: '#FF6B4A' }}>→</span>
        {stepDot('#FF9F43', 2, 18)}{route.step2s}
        <span style={{ color: '#FF6B4A' }}>→</span>
        {stepDot('#6366F1', 3, 18)}{info.side} · ô chéo
      </div>
      <StatCells compact distM={route.distM} price={twin?.price} />
      <BookButton info={info} mobile />
    </>
  );
}
