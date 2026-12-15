import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useMap, useMapApi } from '../core/MapContext';
import { TWIN_SLOTS } from '../lot/useLotData';
import { PAY_METHODS } from '../../customer/bookingFlow';
import { getBookingFlow, useFlow } from '../../customer/webFlow';
import { TYPE_LABEL, UNIT_LABEL, countdown, money, parseLocal, when } from '../../customer/format';

// Đặt chỗ ngay trên thẻ ô của mô hình 3D: mỗi trạng thái chỉ vài thông tin + một nút chính.
// Toàn bộ logic nằm ở customer/bookingFlow.js (dùng chung web/app); file này chỉ vẽ.

const INK2 = '#5A6690';
const chip = (on) => ({
  padding: '7px 11px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
  border: `1.5px solid ${on ? '#6366F1' : '#CBD3F7'}`, background: on ? '#6366F1' : 'rgba(255,255,255,.7)', color: on ? '#fff' : '#1E2A5A',
});
const input = { width: '100%', padding: '10px 12px', borderRadius: 12, border: '1.5px solid #CBD3F7', fontSize: 14, background: 'rgba(255,255,255,.85)' };
const note = (bg, ink) => ({ padding: '9px 12px', borderRadius: 14, background: bg, color: ink, fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 });

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

function Cta({ children, onClick, disabled, mobile, type = 'button' }) {
  return (
    <button type={type} className={mobile ? 'pk-cta' : 'pk-cta pk-btn'} disabled={disabled} onClick={onClick}
      style={{ marginTop: mobile ? 0 : 12, opacity: disabled ? 0.55 : 1, cursor: disabled ? 'not-allowed' : 'pointer', boxShadow: mobile ? '0 10px 24px rgba(99,102,241,.4)' : undefined }}>
      {children}
    </button>
  );
}

function LinkBtn({ children, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ background: 'none', border: 0, padding: 0, color: '#4F46E5', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
      {children}
    </button>
  );
}

/** Cách trả qua VNPay (mặc định quét QR, nhớ lần chọn trước). */
function PayMethods({ inline = false }) {
  const method = useFlow((s) => s.payMethod);
  const f = getBookingFlow().getState();
  const pick = (on) => ({
    ...chip(on), padding: '5px 9px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5,
  });
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      {inline && <span style={{ fontSize: 11.5, fontWeight: 700, color: INK2, width: 34, flexShrink: 0 }}>Trả</span>}
      <div role="radiogroup" aria-label="Cách thanh toán" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {PAY_METHODS.map((m) => (
          <button key={m.key} type="button" role="radio" aria-checked={method === m.key} title={m.hint}
            style={pick(method === m.key)} onClick={() => f.setPayMethod(m.key)}>
            {m.key === 'VNPAYQR' && <QrGlyph />}{m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function QrGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3M21 14v.01M14 21h3M21 18v3" />
    </svg>
  );
}

/** Chọn ô theo mã trên mô hình (camera bay tới) — dùng cho "Xem ô của tôi". */
function useFocusSlot() {
  const store = useMapApi();
  return (code) => {
    const i = TWIN_SLOTS.findIndex((s) => s.code === code);
    const st = store.getState();
    if (i < 0 || st.level !== 'lot' || st.sel.lot === i) return; // select() trên ô đang chọn sẽ bỏ chọn
    st.select(i, { x: TWIN_SLOTS[i].cx, y: TWIN_SLOTS[i].cy });
  };
}

const formBox = (mobile) => ({ display: 'flex', flexDirection: 'column', gap: 8, marginTop: mobile ? 0 : 12 });
const title = { fontSize: 13.5, fontWeight: 800 };
const errBox = (error) => error && <div style={note('#FDE2E2', '#9B1C1C')}>{error}</div>;

function LoginForm({ mobile }) {
  const busy = useFlow((s) => s.busy);
  const error = useFlow((s) => s.error);
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const f = getBookingFlow().getState();
  return (
    <form onSubmit={(e) => { e.preventDefault(); f.login(u.trim(), p); }} style={formBox(mobile)}>
      <div style={title}>Đăng nhập để giữ ô này</div>
      <input style={input} placeholder="Email hoặc tên đăng nhập" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
      <input style={input} placeholder="Mật khẩu" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
      <a href="/forgot-password" style={{ alignSelf: 'flex-end', fontSize: 12.5, fontWeight: 700, color: '#4F46E5', textDecoration: 'none' }}>Quên mật khẩu?</a>
      {errBox(error)}
      <Cta type="submit" mobile={mobile} disabled={busy || !u || !p}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Cta>
      <div style={{ fontSize: 12.5, color: INK2 }}>Chưa có tài khoản? <LinkBtn onClick={() => f.showRegister()}>Đăng ký nhanh</LinkBtn></div>
      {/* Tài khoản nội bộ đăng nhập nhầm ở bản đồ khách → chỉ sang cổng vận hành. */}
      {error && error.includes('không phải tài khoản khách hàng') && (
        <div style={{ fontSize: 12.5, color: INK2 }}>Nhân viên / quản lý? <a href="/portal/login" style={{ color: '#4F46E5', fontWeight: 700 }}>Mở cổng nội bộ</a></div>
      )}
    </form>
  );
}

/** Đăng ký ngay trên thẻ: 4 ô, tên đăng nhập chính là email. */
function RegisterForm({ mobile }) {
  const busy = useFlow((s) => s.busy);
  const error = useFlow((s) => s.error);
  const [v, setV] = useState({ fullName: '', email: '', phone: '', password: '' });
  const f = getBookingFlow().getState();
  const bind = (k) => ({ value: v[k], onChange: (e) => setV((o) => ({ ...o, [k]: e.target.value })) });
  const ok = v.fullName.trim() && /\S+@\S+\.\S+/.test(v.email) && v.password.length >= 6;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) f.register(v); }} style={formBox(mobile)}>
      <div style={title}>Tạo tài khoản để giữ ô này</div>
      <input style={input} placeholder="Họ và tên" autoComplete="name" {...bind('fullName')} />
      <input style={input} placeholder="Email" type="email" autoComplete="email" {...bind('email')} />
      <input style={input} placeholder="Số điện thoại (không bắt buộc)" type="tel" autoComplete="tel" {...bind('phone')} />
      <input style={input} placeholder="Mật khẩu (từ 6 ký tự)" type="password" autoComplete="new-password" {...bind('password')} />
      {errBox(error)}
      <Cta type="submit" mobile={mobile} disabled={busy || !ok}>{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</Cta>
      <div style={{ fontSize: 12.5, color: INK2 }}>Đã có tài khoản? <LinkBtn onClick={() => f.showLogin()}>Đăng nhập</LinkBtn></div>
    </form>
  );
}

function VerifyForm({ mobile }) {
  const busy = useFlow((s) => s.busy);
  const error = useFlow((s) => s.error);
  const notice = useFlow((s) => s.notice);
  const pending = useFlow((s) => s.pending);
  const [otp, setOtp] = useState('');
  const f = getBookingFlow().getState();
  return (
    <form onSubmit={(e) => { e.preventDefault(); f.verify(otp); }} style={formBox(mobile)}>
      <div style={title}>Nhập mã 6 số đã gửi tới {pending?.email || 'email của bạn'}</div>
      {pending?.devOtp && <div style={note('#FFF4D6', '#7A5200')}>Môi trường thử nghiệm chưa gửi mail — mã của bạn: <b>{pending.devOtp}</b></div>}
      <input style={{ ...input, letterSpacing: 6, fontSize: 18, fontWeight: 800, textAlign: 'center' }} inputMode="numeric" maxLength={6}
        autoComplete="one-time-code" placeholder="••••••" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
      {errBox(error)}
      {notice && !error && <div style={note('#D7F5E3', '#1F5C3A')}>{notice}</div>}
      <Cta type="submit" mobile={mobile} disabled={busy || otp.length !== 6}>{busy ? 'Đang xác thực…' : 'Xác nhận'}</Cta>
      <div style={{ fontSize: 12.5, color: INK2 }}>Chưa nhận được? <LinkBtn onClick={() => f.resendOtp()}>Gửi lại mã</LinkBtn></div>
    </form>
  );
}

/** Khách chưa có xe phù hợp: thêm xe (loại + biển số) rồi báo giá tiếp. */
function VehicleForm({ mobile }) {
  const busy = useFlow((s) => s.busy);
  const error = useFlow((s) => s.error);
  const types = useFlow((s) => s.vehicleTypes);
  const [typeId, setTypeId] = useState(null);
  const [plate, setPlate] = useState('');
  const f = getBookingFlow().getState();
  const chosen = typeId ?? (types?.find((t) => t.name === 'CAR') || types?.[0])?.id;
  return (
    <form onSubmit={(e) => { e.preventDefault(); f.addVehicle({ vehicleTypeId: chosen, licensePlate: plate }); }} style={formBox(mobile)}>
      <div style={title}>Thêm xe để giữ chỗ</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(types || []).map((t) => (
          <button key={t.id} type="button" style={chip(t.id === chosen)} onClick={() => setTypeId(t.id)}>{t.description || t.name}</button>
        ))}
        {!types && <span style={{ fontSize: 12.5, color: INK2 }}>Đang tải loại xe…</span>}
      </div>
      <input style={{ ...input, textTransform: 'uppercase' }} placeholder="Biển số, vd 51K-123.45" value={plate} onChange={(e) => setPlate(e.target.value)} />
      {errBox(error)}
      <Cta type="submit" mobile={mobile} disabled={busy || !chosen || plate.trim().length < 5}>{busy ? 'Đang thêm…' : 'Thêm xe và tiếp tục'}</Cta>
    </form>
  );
}

/** Lựa chọn của báo giá: hình thức · xe · giờ đến · thời lượng. Mặc định đã hợp lệ, chỉ chạm khi muốn đổi. */
function Options({ quote, vehicles }) {
  const f = getBookingFlow().getState();
  const types = quote.availableTypes || [];
  const earliest = parseLocal(quote.earliestStart);
  const start = parseLocal(quote.bookingStartTime);
  // Cùng cách server chọn giờ mặc định: sớm nhất + 5 phút, bỏ giây, làm tròn lên mốc 5 phút.
  const base = earliest
    ? new Date(Math.ceil(Math.floor((earliest.getTime() + 5 * 60_000) / 60_000) / 5) * 300_000) : start;
  const starts = [0, 30, 60].map((m) => new Date(base.getTime() + m * 60_000));
  const hours = quote.bookingType === 'HOURLY'
    ? Math.round((parseLocal(quote.bookingEndTime) - start) / 3600_000) : null;
  // Chỉ những xe cùng cỡ với xe vừa báo giá được mới vào được ô này.
  const current = vehicles?.find((v) => v.id === quote.vehicleId);
  const fits = (vehicles || []).filter((v) => v.vehicleType?.slotSize === current?.vehicleType?.slotSize);
  const nextVehicle = fits.length > 1 ? fits[(fits.findIndex((v) => v.id === quote.vehicleId) + 1) % fits.length] : null;
  const row = { display: 'flex', gap: 6, alignItems: 'center' };
  const label = { fontSize: 11.5, fontWeight: 700, color: INK2, width: 34, flexShrink: 0 };
  const small = (on) => ({ ...chip(on), padding: '6px 10px' });
  const units = quote.durationUnits || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {types.length > 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${types.length}, 1fr)`, gap: 4, padding: 3, borderRadius: 999, background: 'rgba(203,211,247,.55)' }}>
          {types.map((t) => {
            const on = t === quote.bookingType;
            return (
              <button key={t} type="button" onClick={() => f.setType(t)}
                style={{ border: 0, borderRadius: 999, padding: '7px 0', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: on ? '#6366F1' : 'transparent', color: on ? '#fff' : '#28336B' }}>
                {TYPE_LABEL[t] || t}
              </button>
            );
          })}
        </div>
      )}
      <div style={{ ...row, fontSize: 13 }}>
        <span style={label}>Xe</span>
        <b>{quote.licensePlate}</b>
        {nextVehicle && <LinkBtn onClick={() => f.setVehicle(nextVehicle.id)}>Đổi xe</LinkBtn>}
      </div>
      <div style={row}><span style={label}>Đến</span>
        {starts.map((d) => <button key={d.getTime()} type="button" style={small(Math.abs(d - start) < 60_000)} onClick={() => f.setStart(d)}>{when(d)}</button>)}
      </div>
      {hours != null ? (
        <div style={row}><span style={label}>Gửi</span>
          {[1, 2, 4].map((h) => <button key={h} type="button" style={small(h === hours)} onClick={() => f.setHours(h)}>{h} giờ</button>)}
        </div>
      ) : (
        <div style={row}><span style={label}>Gói</span>
          <button type="button" style={small(false)} onClick={() => f.setUnits(units - 1)} disabled={units <= 1}>−</button>
          <span style={{ fontSize: 13.5, fontWeight: 800, minWidth: 64, textAlign: 'center' }}>{units} {UNIT_LABEL[quote.bookingType]}</span>
          <button type="button" style={small(false)} onClick={() => f.setUnits(units + 1)}>+</button>
        </div>
      )}
      {Number(quote.payNow) > 0 && <PayMethods inline />}
    </div>
  );
}

/** Tóm tắt tiền: một dòng, kèm quy tắc giá của bãi (thu gọn) để khách biết đến sớm / ra trễ / huỷ thì sao. */
function PriceLine({ quote }) {
  const rules = quote.rules || [];
  const extra = rules.length > 0 && (
    <details style={{ marginTop: 4 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Quy tắc giá</summary>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontWeight: 500 }}>
        {rules.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </details>
  );
  if (quote.prepayMode === 'FLAT') {
    return <div style={note('#D7F5E3', '#1F5C3A')}>Trọn gói <b>{money(quote.payNow)}</b> · đến {when(quote.bookingEndTime)} · trả trước để nhận QR{extra}</div>;
  }
  if (quote.prepaid) {
    return (
      <div style={note('#D7F5E3', '#1F5C3A')}>
        Trả trước <b>{money(quote.payNow)}</b> ({money(quote.hourlyRate)}/giờ) · ra đúng giờ không trả thêm{extra}
      </div>
    );
  }
  return (
    <div style={note('#DDE4FF', '#28336B')}>
      Tạm tính <b>{money(quote.estimatedFee)}</b> ({money(quote.hourlyRate)}/giờ)
      {Number(quote.payNow) > 0 ? <> · trả trước <b>{money(quote.payNow)}</b>, được trừ khi ra</> : ''}{extra}
    </div>
  );
}

/** Thẻ booking còn hiệu lực của khách: chờ thanh toán → QR → đang đỗ. */
export function ActiveBooking({ mobile = false }) {
  const b = useFlow((s) => s.active);
  const phase = useFlow((s) => s.phase);
  const error = useFlow((s) => s.error);
  const focus = useFocusSlot();
  const now = useNow();
  if (!b) return null;
  const f = getBookingFlow().getState();
  const left = (parseLocal(b.expiredAt) - now) / 1000;
  const busy = phase === 'saving' || phase === 'paying';
  const head = (eyebrow, title) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
      <div>
        <div className="pk-eyebrow">{eyebrow}</div>
        <div style={{ fontSize: mobile ? 24 : 30, fontWeight: 800, lineHeight: 1.1, marginTop: 4 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: INK2, marginTop: 2 }}>{b.licensePlate} · {b.buildingName}</div>
      </div>
      <LinkBtn onClick={() => focus(b.slotCode)}>Xem ô</LinkBtn>
    </div>
  );
  const err = error && <div style={note('#FDE2E2', '#9B1C1C')}>{error}</div>;

  if (b.status === 'PENDING_PAYMENT') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {head('CHỜ THANH TOÁN', `Ô ${b.slotCode}`)}
        <div style={note('#FFE9DE', '#7C2D12')}>Thanh toán <b>{money(b.depositAmount)}</b> trong <b>{countdown(left)}</b> để giữ ô, nếu không ô sẽ được nhả.</div>
        <PayMethods />
        {err}
        <Cta mobile={mobile} disabled={busy || left <= 0} onClick={() => f.pay()}>{phase === 'paying' ? 'Đang mở VNPay…' : `Thanh toán ${money(b.depositAmount)}`}</Cta>
        <LinkBtn onClick={() => f.cancel()}>Huỷ giữ chỗ</LinkBtn>
      </div>
    );
  }
  if (b.status === 'CONFIRMED') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {head('ĐÃ GIỮ CHỖ', `Ô ${b.slotCode}`)}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {b.qrToken && <div style={{ background: '#fff', padding: 6, borderRadius: 12, flexShrink: 0 }}><QRCodeSVG value={b.qrToken} size={mobile ? 104 : 120} level="L" /></div>}
          <div style={{ fontSize: 13, lineHeight: 1.55 }}>
            Đưa mã này ở <b>Cổng 1</b>.<br />
            Đến trước <b>{when(b.expiredAt)}</b><br />
            <span style={{ color: INK2 }}>{when(b.bookingStartTime)} → {when(b.bookingEndTime)}</span>
          </div>
        </div>
        {err}
        <LinkBtn onClick={() => f.cancel()}>Huỷ giữ chỗ</LinkBtn>
      </div>
    );
  }
  if (b.status === 'WAITING_PAYMENT') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {head('CHỜ TRẢ PHÍ RA', `Ô ${b.slotCode}`)}
        <div style={note('#FFE9DE', '#7C2D12')}>Trả phí gửi xe ngay tại đây (đã trừ tiền trả trước), xong đưa xe qua <b>Cổng 2</b>.</div>
        <PayMethods />
        {err}
        <Cta mobile={mobile} disabled={busy} onClick={() => f.payExit()}>{phase === 'paying' ? 'Đang mở VNPay…' : 'Trả phí gửi xe'}</Cta>
      </div>
    );
  }
  // CHECKED_IN
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {head('ĐANG ĐỖ', `Ô ${b.slotCode}`)}
      <div style={note('#DDE4FF', '#28336B')}>Gói đến <b>{when(b.bookingEndTime)}</b>. Ra bằng <b>Cổng 2</b>.</div>
    </div>
  );
}

/** Phần đặt chỗ trong thẻ ô đang chọn. */
export function SlotBooking({ info, mobile = false }) {
  const slotId = useMap((s) => s.lotSlots?.byCode?.[info.code]?.id);
  const phase = useFlow((s) => s.phase);
  const quote = useFlow((s) => s.quote);
  const vehicles = useFlow((s) => s.vehicles);
  const error = useFlow((s) => s.error);
  const active = useFlow((s) => s.active);
  const focus = useFocusSlot();
  const f = getBookingFlow().getState();

  const bookable = info.free && !!slotId && !active;
  useEffect(() => {
    getBookingFlow().getState().pick(bookable ? { id: slotId, code: info.code } : null);
  }, [bookable, slotId, info.code]);
  useEffect(() => () => getBookingFlow().getState().pick(null), []);

  if (active && active.slotCode === info.code) return <div style={{ marginTop: mobile ? 0 : 12 }}><ActiveBooking mobile={mobile} /></div>;
  if (active) {
    return (
      <div style={{ ...note('#FFE9DE', '#7C2D12'), marginTop: mobile ? 0 : 12 }}>
        Bạn đang có chỗ ở ô <b>{active.slotCode}</b>. <LinkBtn onClick={() => focus(active.slotCode)}>Xem</LinkBtn>
      </div>
    );
  }
  if (!info.free) return <Cta mobile={mobile} disabled>Ô {info.status.toLowerCase()} · chọn ô khác</Cta>;
  if (!slotId) return <Cta mobile={mobile} disabled>Đang tải trạng thái ô…</Cta>;
  if (phase === 'login') return <LoginForm mobile={mobile} />;
  if (phase === 'register') return <RegisterForm mobile={mobile} />;
  if (phase === 'verify') return <VerifyForm mobile={mobile} />;
  if (phase === 'vehicle') return <VehicleForm mobile={mobile} />;

  const busy = phase === 'loading' || phase === 'saving' || phase === 'paying';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: mobile ? 0 : 14 }}>
      {quote && <Options quote={quote} vehicles={vehicles} />}
      {phase === 'loading' && !quote && <div style={{ fontSize: 13, color: INK2 }}>Đang tính giá…</div>}
      {/* App: giá + nút chính luôn nằm ở đáy sheet, không phải cuộn mới thấy. */}
      <div style={mobile ? { position: 'sticky', bottom: 0, display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10, background: 'linear-gradient(rgba(238,240,255,0), #EEF0FF 22%)' } : { display: 'flex', flexDirection: 'column', gap: 0 }}>
      {quote && <PriceLine quote={quote} />}
      {error && (
        <div style={note('#FDE2E2', '#9B1C1C')}>
          {error}{' '}
          {/không phù hợp|kích cỡ/i.test(error)
            ? <LinkBtn onClick={() => f.showAddVehicle()}>Thêm xe khác</LinkBtn>
            : <LinkBtn onClick={() => f.setType(quote?.bookingType ?? null)}>Thử lại</LinkBtn>}
        </div>
      )}
      <Cta mobile={mobile} disabled={!quote || busy || phase !== 'ready'} onClick={() => f.hold()}>
        {phase === 'saving' ? 'Đang giữ chỗ…' : phase === 'paying' ? 'Đang mở VNPay…' : quote
          ? `Giữ chỗ · trả ${money(quote.payNow)}` : 'Giữ chỗ'}
      </Cta>
      </div>
    </div>
  );
}
