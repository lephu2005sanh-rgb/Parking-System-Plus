import { useState } from 'react';
import { customerApi as api } from '../../customer/webFlow';
import { errorText } from '../../customer/customerApi';
import { useAccount } from '../useAccountData';
import { DateSelect, Head, LoadError, Skeleton } from '../ui';

const FIELDS = [
  ['fullName', 'Họ và tên', 'text'],
  ['phone', 'Số điện thoại', 'tel'],
  ['email', 'Email', 'email'],
  ['dateOfBirth', 'Ngày sinh', 'date'],
  ['city', 'Tỉnh / thành', 'text'],
  ['address', 'Địa chỉ', 'text'],
];

function InfoForm({ me, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, me?.[k] ?? ''])));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]));
      onSaved(await api.updateMe(body));
      setMsg(['ok', 'Đã lưu thông tin.']);
    } catch (err) { setMsg(['bad', errorText(err, 'Chưa lưu được.')]); }
    setBusy(false);
  };
  return (
    <form className="ac-card" onSubmit={submit}>
      <h2>Thông tin cá nhân</h2>
      <div className="ac-form">
        {FIELDS.map(([k, label, type]) => (type === 'date' ? (
          <div key={k} className="ac-field">{label}
            <DateSelect value={form[k] ?? ''} onChange={(v) => setForm((f) => ({ ...f, [k]: v }))} />
          </div>
        ) : (
          <label key={k} className="ac-field">{label}
            <input className="ac-input" type={type} value={form[k] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
          </label>
        )))}
      </div>
      {msg && <div className={`ac-note ${msg[0]}`} style={{ marginTop: 12 }}>{msg[1]}</div>}
      <button type="submit" className="ac-btn" style={{ marginTop: 14 }} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
    </form>
  );
}

function PasswordForm() {
  const empty = { currentPassword: '', newPassword: '', confirmPassword: '' };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const mismatch = form.confirmPassword && form.newPassword !== form.confirmPassword;
  const submit = async (e) => {
    e.preventDefault();
    if (mismatch) return;
    setBusy(true); setMsg(null);
    try {
      await api.changePassword(form);
      setForm(empty);
      setMsg(['ok', 'Đã đổi mật khẩu.']);
    } catch (err) { setMsg(['bad', errorText(err, 'Chưa đổi được mật khẩu.')]); }
    setBusy(false);
  };
  const field = (k, label) => (
    <label className="ac-field">{label}
      <input className="ac-input" type="password" required minLength={k === 'currentPassword' ? 1 : 8} autoComplete={k === 'currentPassword' ? 'current-password' : 'new-password'}
        value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
    </label>
  );
  return (
    <form className="ac-card" onSubmit={submit}>
      <h2>Đổi mật khẩu</h2>
      <div className="ac-form">
        {field('currentPassword', 'Mật khẩu hiện tại')}
        {field('newPassword', 'Mật khẩu mới (≥ 8 ký tự)')}
        {field('confirmPassword', 'Nhập lại mật khẩu mới')}
      </div>
      {mismatch && <div className="ac-note warn" style={{ marginTop: 12 }}>Hai mật khẩu mới chưa khớp.</div>}
      {msg && <div className={`ac-note ${msg[0]}`} style={{ marginTop: 12 }}>{msg[1]}</div>}
      <button type="submit" className="ac-btn" style={{ marginTop: 14 }} disabled={busy || mismatch}>{busy ? 'Đang đổi…' : 'Đổi mật khẩu'}</button>
    </form>
  );
}

export default function Profile() {
  const { me, loading, errors, reload, setData } = useAccount();
  return (
    <>
      <Head eyebrow="Tài khoản" title="Hồ sơ & bảo mật" sub={me ? `Tên đăng nhập: ${me.username}` : undefined} />
      <LoadError error={errors.me} onRetry={() => reload(['me'])} />
      {loading || !me ? <Skeleton rows={3} /> : (
        <InfoForm key={me.updatedAt || me.userId} me={me} onSaved={(next) => setData((d) => ({ ...d, me: { ...d.me, ...next } }))} />
      )}
      <PasswordForm />
    </>
  );
}
