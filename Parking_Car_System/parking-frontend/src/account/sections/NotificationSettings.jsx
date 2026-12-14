import { useEffect, useRef, useState } from 'react';
import { customerApi as api } from '../../customer/webFlow';
import { errorText } from '../../customer/customerApi';
import { requestCalendarCode } from '../../customer/googleCalendarAuth';
import { Select, Skeleton } from '../ui';

// Khách tự chọn cách nhận thông báo; backend áp dụng khi gửi email (EmailService) và khi thêm lịch.
// "Tự thêm vào lịch": đã kết nối Google Calendar thì thanh toán xong là lịch có ngay (không hỏi gì);
// chưa kết nối thì email xác nhận kèm tệp lịch để khách mở là lưu.

const DEFAULTS = { emailBooking: true, emailReceipt: true, calendarInvite: true, reminderMinutes: 30 };
const REMINDERS = [
  { value: 0, label: 'Không nhắc' },
  { value: 15, label: 'Trước 15 phút' },
  { value: 30, label: 'Trước 30 phút' },
  { value: 60, label: 'Trước 1 giờ' },
  { value: 120, label: 'Trước 2 giờ' },
];

function Switch({ on, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="ac-switch"
      disabled={disabled} onClick={() => onChange(!on)} />
  );
}

function Row({ title, hint, off, children }) {
  return (
    <div className={`ac-pref${off ? ' off' : ''}`}>
      <span><b>{title}</b><small>{hint}</small></span>
      {children}
    </div>
  );
}

export default function NotificationSettings() {
  const [prefs, setPrefs] = useState(null);
  const [status, setStatus] = useState(null); // { tone, text }
  const [gcal, setGcal] = useState({ available: false, connected: false, email: null });
  const [linking, setLinking] = useState(false);
  const [email, setEmail] = useState(null); // gợi ý sẵn tài khoản Google trong popup
  const seq = useRef(0); // bấm nhanh nhiều lần: chỉ nhận kết quả của lần lưu mới nhất

  useEffect(() => {
    let alive = true;
    api.notificationSettings()
      .then((p) => { if (alive) setPrefs({ ...DEFAULTS, ...p }); })
      .catch(() => { if (alive) { setPrefs(DEFAULTS); setStatus({ tone: 'bad', text: 'Chưa tải được cài đặt, đang hiện mặc định.' }); } });
    api.me().then((m) => { if (alive) setEmail(m?.email || null); }).catch(() => {});
    api.googleCalendar()
      .then((g) => { if (alive && g) setGcal(g); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const connectGoogle = async () => {
    setLinking(true);
    setStatus({ tone: 'muted', text: 'Đang kết nối Google Calendar…' });
    try {
      const code = await requestCalendarCode(email);
      setGcal(await api.connectGoogleCalendar(code));
      setStatus({ tone: 'ok', text: 'Đã kết nối Google Calendar.' });
    } catch (err) {
      setStatus({ tone: 'bad', text: err?.response ? errorText(err, 'Chưa kết nối được.') : (err?.message || 'Chưa kết nối được.') });
    } finally {
      setLinking(false);
    }
  };

  const disconnectGoogle = async () => {
    setLinking(true);
    try {
      setGcal(await api.disconnectGoogleCalendar());
      setStatus({ tone: 'ok', text: 'Đã ngắt kết nối Google Calendar.' });
    } catch (err) {
      setStatus({ tone: 'bad', text: errorText(err, 'Chưa ngắt được, thử lại sau.') });
    } finally {
      setLinking(false);
    }
  };

  // Lưu ngay mỗi lần đổi; lỗi thì trả về giá trị cũ.
  const change = (patch) => {
    const prev = prefs;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setStatus({ tone: 'muted', text: 'Đang lưu…' });
    const mine = ++seq.current;
    api.saveNotificationSettings(next)
      .then((saved) => {
        if (mine !== seq.current) return;
        setPrefs({ ...DEFAULTS, ...saved });
        setStatus({ tone: 'ok', text: 'Đã lưu.' });
      })
      .catch((err) => {
        if (mine !== seq.current) return;
        setPrefs(prev);
        setStatus({ tone: 'bad', text: errorText(err, 'Chưa lưu được, thử lại sau.') });
      });
  };

  const calendarOff = prefs && !prefs.calendarInvite;
  // Chưa kết nối Google thì lịch chỉ đi theo email xác nhận (tệp lịch đính kèm).
  const calendarHint = !prefs ? '' : !prefs.calendarInvite
    ? 'Đang tắt: không thêm lịch gửi xe.'
    : gcal.connected
      ? `Thanh toán xong là lịch gửi xe có ngay trong Google Calendar${gcal.email ? ` (${gcal.email})` : ''}, không cần bấm gì.`
      : gcal.available
        ? `Kết nối Google Calendar để lịch tự thêm sau khi thanh toán.${prefs.emailBooking ? ' Chưa kết nối thì email xác nhận kèm tệp lịch.' : ''}`
        : prefs.emailBooking
          ? 'Email xác nhận kèm tệp lịch, mở tệp là lưu vào lịch của bạn.'
          : 'Cần bật email xác nhận đặt chỗ để nhận tệp lịch.';
  return (
    <section className="ac-card">
      <div className="ac-card-head">
        <h2>Cài đặt thông báo</h2>
        {status && <span style={{ fontSize: 12.5, fontWeight: 700, color: status.tone === 'bad' ? '#B42318' : status.tone === 'ok' ? '#15803D' : 'var(--ink2)' }} role="status">{status.text}</span>}
      </div>
      {!prefs ? <Skeleton rows={3} /> : (
        <>
          <Row title="Email xác nhận đặt chỗ" hint="Gửi mã QR vào bãi sau khi thanh toán. Mã QR vẫn luôn có trong mục Chuyến đi.">
            <Switch label="Email xác nhận đặt chỗ" on={prefs.emailBooking} onChange={(v) => change({ emailBooking: v })} />
          </Row>
          <Row title="Tự thêm vào lịch" hint={calendarHint}>
            <Switch label="Tự thêm vào lịch" on={prefs.calendarInvite} onChange={(v) => change({ calendarInvite: v })} />
          </Row>
          {prefs.calendarInvite && gcal.available && (
            <Row title="Google Calendar" hint={gcal.connected ? `Đã kết nối${gcal.email ? `: ${gcal.email}` : ''}.` : 'Chưa kết nối.'}>
              {gcal.connected
                ? <button type="button" className="ac-btn ghost sm" disabled={linking} onClick={disconnectGoogle}>Ngắt kết nối</button>
                : <button type="button" className="ac-btn sm" disabled={linking} onClick={connectGoogle}>{linking ? 'Đang mở Google…' : 'Kết nối'}</button>}
            </Row>
          )}
          <Row title="Nhắc trước giờ vào bãi" off={calendarOff} hint={calendarOff ? 'Cần bật tự thêm vào lịch.' : 'Lịch trên điện thoại/máy tính sẽ nhắc bạn.'}>
            <div style={{ width: 160 }}>
              <Select aria-label="Nhắc trước giờ vào bãi" value={prefs.reminderMinutes} options={REMINDERS} disabled={calendarOff}
                onChange={(v) => change({ reminderMinutes: Number(v) })} />
            </div>
          </Row>
          <Row title="Email biên lai thanh toán" hint="Gửi biên lai khi bạn trả phí gửi xe lúc ra bãi.">
            <Switch label="Email biên lai thanh toán" on={prefs.emailReceipt} onChange={(v) => change({ emailReceipt: v })} />
          </Row>
        </>
      )}
    </section>
  );
}
