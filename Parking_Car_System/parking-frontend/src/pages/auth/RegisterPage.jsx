import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth/authApi";
import { unwrapApiData } from "../../utils/api";
import { Alert, AuthShell, Field, PasswordField, StrengthMeter, Submit } from "./AuthShell";
import { errorMessage } from "./authKit";

const EMPTY = { fullName: "", username: "", email: "", phone: "", password: "", confirm: "" };

/** Đăng ký tài khoản khách → gửi OTP qua email → sang trang xác thực. */
export default function RegisterPage() {
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const mismatch = form.confirm && form.password !== form.confirm;
  const usernameBad = form.username && !/^[A-Za-z0-9._-]{3,50}$/.test(form.username);
  const ready = form.fullName.trim() && form.username && !usernameBad && form.email
    && form.password.length >= 6 && form.password === form.confirm;

  const submit = async (event) => {
    event.preventDefault();
    if (!ready) return;
    setLoading(true);
    setError("");
    try {
      const res = await authApi.register({
        username: form.username.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      const data = unwrapApiData(res.data, {});
      navigate("/verify-email", {
        state: { username: form.username.trim(), email: form.email.trim(), devOtp: data?.devOtp, from },
      });
    } catch (err) {
      setError(errorMessage(err, "Đăng ký thất bại, thử lại sau."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="customer"
      heroTitle="Tạo tài khoản"
      heroText="Một phút để bắt đầu đặt chỗ gửi xe."
      title="Đăng ký"
      subtitle="Mã xác thực sẽ được gửi về email của bạn."
      footer={<span>Đã có tài khoản? <Link to="/login" state={{ from }}>Đăng nhập</Link></span>}
    >
      <Alert>{error}</Alert>
      <form onSubmit={submit} className="as-form">
        <Field id="rg-name" label="Họ và tên" autoComplete="name" autoFocus required value={form.fullName} onChange={set("fullName")} />
        <div className="as-row">
          <Field
            id="rg-username"
            label="Tên đăng nhập"
            autoComplete="username"
            required
            value={form.username}
            onChange={set("username")}
            hint={usernameBad ? "3–50 ký tự: chữ, số, dấu . _ -" : null}
          />
          <Field id="rg-phone" label="Số điện thoại" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} />
        </div>
        <Field id="rg-email" label="Email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
        <PasswordField id="rg-password" label="Mật khẩu" autoComplete="new-password" required value={form.password} onChange={set("password")} hint="Tối thiểu 6 ký tự" />
        <StrengthMeter password={form.password} />
        <PasswordField
          id="rg-confirm"
          label="Nhập lại mật khẩu"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={set("confirm")}
          hint={mismatch ? "Mật khẩu nhập lại chưa khớp" : null}
        />
        <Submit loading={loading} disabled={!ready} loadingText="Đang tạo tài khoản…">Tạo tài khoản</Submit>
      </form>
    </AuthShell>
  );
}
