import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth/authApi";
import { unwrapApiData } from "../../utils/api";
import { getRole, getToken } from "../../utils/auth";
import { isStaffRole, landingAfterLogin, persistSession, readSession, routeForRole } from "../../utils/authSession";
import { Alert, AuthShell, Field, PasswordField, Submit } from "./AuthShell";
import { errorMessage, useRememberedUsername } from "./authKit";

/** Cổng đăng nhập nội bộ (admin / quản lý / nhân viên). Tài khoản khách không vào được. */
export default function StaffLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [savedUser, rememberUser] = useRememberedUsername("portal");
  const [form, setForm] = useState({ username: location.state?.username || savedUser, password: "" });
  const [remember, setRemember] = useState(Boolean(savedUser));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const notice = location.state?.notice;

  useEffect(() => {
    const role = getToken() ? getRole() : null;
    if (role && isStaffRole(role)) navigate(routeForRole(role), { replace: true });
  }, [navigate]);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const username = form.username.trim();
      const res = await authApi.login({ username, password: form.password });
      const session = readSession(unwrapApiData(res.data, {}));
      if (!session.token) throw new Error("Không nhận được phiên đăng nhập.");
      if (!isStaffRole(session.role)) {
        setError("Tài khoản này không có quyền vào cổng nội bộ.");
        return;
      }
      rememberUser(remember, username);
      persistSession(session);
      navigate(landingAfterLogin(session.role, from), { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Sai tài khoản hoặc mật khẩu."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="portal"
      heroTitle="Đăng nhập nội bộ"
      heroText="Dành cho đội ngũ vận hành bãi xe."
      title="Đăng nhập"
      subtitle={from ? <>Tiếp tục tới <b>{from}</b> sau khi đăng nhập.</> : null}
      footer={<span>Cần cấp hoặc mở khoá tài khoản? Liên hệ quản trị viên.</span>}
    >
      <Alert tone="ok">{notice}</Alert>
      <Alert>{error}</Alert>
      <form onSubmit={submit} className="as-form">
        <Field
          id="pl-username"
          label="Tên đăng nhập hoặc email"
          autoComplete="username"
          autoFocus={!form.username}
          required
          value={form.username}
          onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
        />
        <PasswordField
          id="pl-password"
          label="Mật khẩu"
          aside={<Link to="/portal/forgot-password" className="as-link">Quên mật khẩu?</Link>}
          autoComplete="current-password"
          autoFocus={Boolean(form.username)}
          required
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
        />
        <label className="as-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Ghi nhớ tên đăng nhập trên máy này
        </label>
        <Submit loading={loading} disabled={!form.username || !form.password} loadingText="Đang đăng nhập…">
          Đăng nhập
        </Submit>
      </form>
    </AuthShell>
  );
}
