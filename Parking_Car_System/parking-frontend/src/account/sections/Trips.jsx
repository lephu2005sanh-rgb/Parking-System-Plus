import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { customerApi as api, getBookingFlow } from '../../customer/webFlow';
import { errorText } from '../../customer/customerApi';
import { TYPE_LABEL, money, when } from '../../customer/format';
import { bookingEvent, downloadIcs, googleCalendarUrl } from '../../customer/calendar';
import { PAY_METHOD, PAY_STATUS, PAY_TYPE, TRIP_GROUP, duration, filterTrips, tripTimeline } from '../../customer/account';
import { useAccount } from '../useAccountData';
import { Empty, Head, LoadError, Skeleton, Tag } from '../ui';

const GROUPS = [['all', 'Tất cả'], ...Object.entries(TRIP_GROUP)];

/** Tiền của chuyến: số đã trả thật; chưa trả thì phí tạm tính / tiền giữ chỗ (chuyến huỷ chưa trả → —). */
function tripAmount(t) {
  if (t.paid) return money(t.paid);
  if (t.view.group === 'cancelled') return '—';
  if (t.fee != null) return money(t.fee);
  return t.deposit ? money(t.deposit) : '—';
}

export function TripRow({ trip: t }) {
  const navigate = useNavigate();
  const sub = [t.licensePlate, when(t.at), t.entryTime && t.exitTime ? duration(t.entryTime, t.exitTime) : TYPE_LABEL[t.bookingType]]
    .filter(Boolean).join(' · ');
  return (
    <button type="button" className="ac-row" onClick={() => navigate(`/account/trips?id=${t.key}`)}>
      <span className="ac-slot">{t.slotCode || '—'}</span>
      <span style={{ minWidth: 0 }}>
        <span className="ac-row-title" style={{ display: 'block' }}>{t.buildingName || 'Bãi xe'}{t.zoneName ? ` · Zone ${t.zoneName}` : ''}</span>
        <span className="ac-row-sub" style={{ display: 'block' }}>{sub}</span>
      </span>
      <span className="ac-row-end">{tripAmount(t)}<Tag tone={t.view.tone}>{t.view.label}</Tag></span>
    </button>
  );
}

/** Thêm lịch hẹn vào Google Calendar hoặc tải .ics (Outlook, iPhone); lịch nhắc trước 30 phút. */
function CalendarButtons({ booking }) {
  const ev = bookingEvent(booking, window.location.origin);
  if (!ev) return null;
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 12 }}>
      <a className="ac-btn ghost" href={googleCalendarUrl(ev)} target="_blank" rel="noreferrer">Thêm vào Google Calendar</a>
      <button type="button" className="ac-btn ghost" onClick={() => downloadIcs(ev, `parksmart-booking-${booking.bookingId}.ics`)}>Tải lịch .ics</button>
    </div>
  );
}

function TripDetail({ trip: t }) {
  const { reload } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const b = t.booking;
  const canCancel = b && (b.status === 'PENDING_PAYMENT' || b.status === 'CONFIRMED');
  const cancel = async () => {
    if (!window.confirm(`Huỷ giữ ô ${t.slotCode}?`)) return;
    setBusy(true); setError(null);
    try {
      await api.cancel(t.bookingId);
      getBookingFlow().getState().refresh();
      await reload(['bookings', 'payments']);
    } catch (err) { setError(errorText(err, 'Chưa huỷ được.')); }
    setBusy(false);
  };
  // Ba nhóm, mỗi hàng là lưới 3 cột cố định — mỗi ô một mốc/một con số; dự kiến và thực tế ở hai hàng riêng.
  const groups = [
    ['Chuyến', [[
      ['Xe', t.licensePlate],
      ['Hình thức', TYPE_LABEL[t.bookingType] || (t.booking ? '—' : 'Vãng lai')],
      ['Vị trí', `Ô ${t.slotCode || '—'}${t.zoneName ? ` · Zone ${t.zoneName}` : ''}`],
    ]]],
    ['Thời gian', [
      t.plannedStart && [
        ['Dự kiến đến', when(t.plannedStart)],
        ['Dự kiến về', t.plannedEnd ? when(t.plannedEnd) : '—'],
        t.booking?.expiredAt && t.view.group === 'open' && !t.entryTime ? ['Giữ chỗ đến', when(t.booking.expiredAt)] : null,
      ].filter(Boolean),
      t.entryTime && [
        ['Vào bãi', when(t.entryTime)],
        ['Ra bãi', t.exitTime ? when(t.exitTime) : 'Đang đỗ'],
        ['Thời gian gửi', duration(t.entryTime, t.exitTime || new Date())],
      ],
    ].filter(Boolean)],
    ['Chi phí', [[
      ['Tiền giữ chỗ', t.deposit ? money(t.deposit) : '—'],
      ['Phí gửi xe', t.fee != null ? money(t.fee) : '—'],
      ['Đã thanh toán', money(t.paid), 'hl'],
    ]]],
  ].filter(([, rows]) => rows.length);
  return (
    <>
      <Head eyebrow={<Link to="/account/trips" className="ac-link">← Tất cả chuyến</Link>} title={`Ô ${t.slotCode || '—'}`} sub={`${t.buildingName || ''}${t.zoneName ? ` · Zone ${t.zoneName}` : ''}`}>
        <Tag tone={t.view.tone}>{t.view.label}</Tag>
      </Head>
      <div className="ac-detail">
        <div>
          <section className="ac-card">
            <h2>Thông tin chuyến</h2>
            {groups.map(([title, rows]) => (
              <div key={title} className="ac-group">
                <div className="ac-group-title">{title}</div>
                {rows.map((row, i) => (
                  <div key={i} className="ac-kv" style={i ? { marginTop: 16 } : undefined}>
                    {row.map(([k, v, cls]) => <div key={k} className={cls}><span>{k}</span><b>{v}</b></div>)}
                  </div>
                ))}
              </div>
            ))}
          </section>
          <section className="ac-card">
            <h2>Thanh toán</h2>
            {t.payments.length ? (
              <div className="ac-list">
                {t.payments.map((p) => {
                  const [label, tone] = PAY_STATUS[p.paymentStatus] || [p.paymentStatus, 'muted'];
                  return (
                    <div key={p.paymentId} className="ac-row static no-lead">
                      <span><span className="ac-row-title" style={{ display: 'block' }}>{PAY_TYPE[p.paymentType] || 'Thanh toán'}</span>
                        <span className="ac-row-sub" style={{ display: 'block' }}>{PAY_METHOD[p.paymentMethod] || ''} · {when(p.paidAt || p.createdAt)}</span></span>
                      <span className="ac-row-end">{money(p.totalAmount)}<Tag tone={tone}>{label}</Tag></span>
                    </div>
                  );
                })}
              </div>
            ) : <div style={{ color: 'var(--ink2)', fontSize: 13.5 }}>Chưa có khoản thanh toán nào.</div>}
          </section>
        </div>
        <div>
          {b?.status === 'CONFIRMED' && b.qrToken && (
            <section className="ac-card" style={{ textAlign: 'center' }}>
              <h2>Mã vào cổng</h2>
              <div className="ac-qr-box" style={{ display: 'inline-block' }}><QRCodeSVG value={b.qrToken} size={160} level="L" /></div>
              <div style={{ fontSize: 13, color: 'var(--ink2)', marginTop: 10 }}>Đến trước <b>{when(b.expiredAt)}</b> · Cổng 1</div>
              <CalendarButtons booking={b} />
            </section>
          )}
          <section className="ac-card">
            <h2>Hành trình</h2>
            <ol className="ac-tl">
              {tripTimeline(t).map((s, i) => <li key={i}>{s.text}{s.amount ? ` · ${money(s.amount)}` : ''}<small>{when(s.at)}</small></li>)}
            </ol>
          </section>
          {error && <div className="ac-note bad">{error}</div>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {canCancel && <button type="button" className="ac-btn danger" disabled={busy} onClick={cancel}>Huỷ giữ chỗ</button>}
            <Link className="ac-btn ghost" to={`/account/support?trip=${t.key}`}>Báo sự cố chuyến này</Link>
          </div>
        </div>
      </div>
    </>
  );
}

export default function Trips() {
  const { trips, loading, errors, reload } = useAccount();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const group = params.get('g') || 'all';
  const id = params.get('id');
  const selected = id && trips.find((t) => t.key === id);
  if (selected) return <TripDetail trip={selected} />;

  const list = filterTrips(trips, group, q);
  return (
    <>
      <Head eyebrow="Lịch sử" title="Chuyến đi" sub="Mỗi chuyến gộp giữ chỗ, lượt vào–ra và thanh toán. Chạm để xem chi tiết." />
      <LoadError error={errors.bookings || errors.sessions} onRetry={() => reload(['bookings', 'sessions', 'payments'])} />
      <section className="ac-card ac-fill">
        <div className="ac-card-head">
          <div className="ac-chips">
            {GROUPS.map(([k, label]) => (
              <button key={k} type="button" className={`ac-chip${group === k ? ' on' : ''}`}
                onClick={() => setParams(k === 'all' ? {} : { g: k }, { replace: true })}>{label}</button>
            ))}
          </div>
          <input className="ac-input" style={{ maxWidth: 260 }} placeholder="Tìm biển số hoặc mã ô" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {loading ? <Skeleton rows={4} /> : list.length
          ? <div className="ac-list">{list.map((t) => <TripRow key={t.key} trip={t} />)}</div>
          : <Empty title={trips.length ? 'Không có chuyến khớp bộ lọc' : 'Chưa có chuyến nào'} action={!trips.length && <a className="ac-btn" href="/map3d?level=lot">Đặt chỗ đầu tiên</a>}>
            {trips.length ? 'Thử bỏ bớt điều kiện lọc.' : 'Chọn một ô trống trên mô hình 3D để bắt đầu.'}
          </Empty>}
      </section>
    </>
  );
}
