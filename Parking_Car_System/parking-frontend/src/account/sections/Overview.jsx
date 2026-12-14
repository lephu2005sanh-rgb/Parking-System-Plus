import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { getBookingFlow, useFlow } from '../../customer/webFlow';
import { countdown, money, parseLocal, when } from '../../customer/format';
import { summarize } from '../../customer/account';
import { useAccount } from '../useAccountData';
import { Empty, Head, Icon, Skeleton } from '../ui';
import { TripRow } from './Trips';

const MAP = '/map3d?level=lot';

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return now;
}

/** Chỗ đang giữ / đang đỗ — cùng nguồn với thẻ trên bản đồ (bookingFlow), thao tác thanh toán/huỷ ngay tại đây. */
function ActiveTrip() {
  const b = useFlow((s) => s.active);
  const phase = useFlow((s) => s.phase);
  const error = useFlow((s) => s.error);
  const now = useNow();
  const { reload } = useAccount();
  if (!b) {
    return (
      <section className="ac-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="ac-eyebrow">Chưa giữ chỗ nào</div>
          <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>Chọn ô trống ngay trên mô hình 3D</div>
          <div style={{ color: 'var(--ink2)', fontSize: 13.5, marginTop: 4 }}>Chạm ô xanh → giữ chỗ → quét QR ở cổng.</div>
        </div>
        <a className="ac-btn" href={MAP}><Icon name="map" />Mở bản đồ đặt chỗ</a>
      </section>
    );
  }
  const f = getBookingFlow().getState();
  const busy = phase === 'saving' || phase === 'paying';
  const left = (parseLocal(b.expiredAt) - now) / 1000;
  const cancel = async () => { await f.cancel(); reload(['bookings', 'payments']); };
  const title = { PENDING_PAYMENT: 'Chờ thanh toán', CONFIRMED: 'Đã giữ chỗ' }[b.status] || 'Đang đỗ';
  return (
    <section className="ac-card" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,.12), rgba(168,85,247,.10)), var(--card)' }}>
      <div className="ac-qr">
        {b.status === 'CONFIRMED' && b.qrToken && (
          <div className="ac-qr-box"><QRCodeSVG value={b.qrToken} size={132} level="L" /></div>
        )}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="ac-eyebrow">{title}</div>
          <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, marginTop: 4 }}>Ô {b.slotCode}</div>
          <div style={{ color: 'var(--ink2)', fontSize: 13.5, marginTop: 4 }}>{b.licensePlate} · {b.buildingName} · {when(b.bookingStartTime)} → {when(b.bookingEndTime)}</div>
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {b.status === 'PENDING_PAYMENT' && (
              <div className="ac-note warn">Thanh toán <b>{money(b.depositAmount)}</b> trong <b>{countdown(left)}</b> để giữ ô, nếu không ô sẽ được nhả.</div>
            )}
            {b.status === 'CONFIRMED' && <div className="ac-note info">Đưa mã QR ở <b>Cổng 1</b>, đến trước <b>{when(b.expiredAt)}</b>.</div>}
            {b.status === 'CHECKED_IN' && <div className="ac-note info">Xe đang trong bãi. Ra bằng <b>Cổng 2</b>.</div>}
            {b.status === 'WAITING_PAYMENT' && <div className="ac-note warn">Đang chờ thanh toán phí gửi xe tại cổng ra.</div>}
            {error && <div className="ac-note bad">{error}</div>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {b.status === 'PENDING_PAYMENT' && (
                <button type="button" className="ac-btn" disabled={busy || left <= 0} onClick={() => f.pay()}>
                  {phase === 'paying' ? 'Đang mở VNPay…' : `Thanh toán ${money(b.depositAmount)}`}
                </button>
              )}
              <a className="ac-btn ghost" href={MAP}>Xem trên bản đồ</a>
              {(b.status === 'PENDING_PAYMENT' || b.status === 'CONFIRMED') && (
                <button type="button" className="ac-btn danger" disabled={busy} onClick={cancel}>Huỷ giữ chỗ</button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Overview() {
  const { me, trips, payments, vehicles, loading } = useAccount();
  const s = summarize(trips, payments || []);
  const name = me?.fullName || me?.username || localStorage.getItem('username') || '';
  const recent = trips.filter((t) => t.view.group !== 'open').slice(0, 8);
  return (
    <>
      <Head eyebrow="Tổng quan" title={`Chào ${name.split(' ').at(-1) || 'bạn'} 👋`} sub="Chỗ đang giữ, lịch sử gửi xe và chi tiêu của bạn — gọn trên một trang." />
      <ActiveTrip />
      <div className="ac-grid">
        {[
          ['Chuyến hoàn tất', loading ? '…' : s.trips],
          ['Đã chi', loading ? '…' : money(s.spent)],
          ['Ô hay đỗ', loading ? '…' : (s.favorite || '—')],
          ['Xe đã đăng ký', loading ? '…' : (vehicles?.length ?? 0)],
        ].map(([label, value]) => (
          <div key={label} className="ac-card ac-stat"><span>{label}</span><b>{value}</b></div>
        ))}
      </div>
      <section className="ac-card ac-fill">
        <div className="ac-card-head">
          <h2>Chuyến gần đây</h2>
          <Link to="/account/trips" className="ac-link">Xem tất cả →</Link>
        </div>
        {loading ? <Skeleton /> : recent.length
          ? <div className="ac-list">{recent.map((t) => <TripRow key={t.key} trip={t} />)}</div>
          : <Empty title="Chưa có chuyến nào">Lịch sử sẽ hiện ở đây sau lần gửi xe đầu tiên.</Empty>}
      </section>
    </>
  );
}
