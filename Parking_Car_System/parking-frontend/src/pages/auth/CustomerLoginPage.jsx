import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth/authApi";
import { unwrapApiData } from "../../utils/api";
import { getRole, getToken } from "../../utils/auth";
import { PORTAL_LOGIN, isStaffRole, landingAfterLogin, persistSession, readSession, routeForRole } from "../../utils/authSession";
import { Alert, AuthShell, Field, PasswordField, Submit } from "./AuthShell";
import { errorMessage, useRememberedUsername } from "./authKit";

const GOOGLE_SRC = "https://accounts.google.com/gsi/client";

function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let s = document.querySelector(`script[src='${GOOGLE_SRC}']`);
    if (!s) {
      s = document.createElement("script");
      s.src = GOOGLE_SRC;
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => resolve(), { once: true });
    s.addEventListener("error", () => reject(new Error("Không tải được Google")), { once: true });
  });
}

/** Đăng nhập khách hàng: tài khoản/mật khẩu hoặc Google. Tài khoản nội bộ được chỉ sang cổng /portal. */
export default function CustomerLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [savedUser, rememberUser] = useRememberedUsername("customer");
  const [form, setForm] = useState({ username: location.state?.username || savedUser, password: "" });
  const [remember, setRemember] = useState(Boolean(savedUser));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [staffAccount, setStaffAccount] = useState(null);
  const [unverified, setUnverified] = useState(null);
  const googleRef = useRef(null);
  const notice = location.state?.notice;

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  const googleEnabled = Boolean(clientId) && (host === "localhost" || host === "127.0.0.1");

  useEffect(() => {
    const role = getToken() ? getRole() : null;
    if (role) navigate(routeForRole(role), { replace: true });
  }, [navigate]);

  /** Phiên khách hợp lệ → lưu và đi tiếp; tài khoản nội bộ → không lưu, chỉ sang cổng nội bộ. */
  const finish = (data, typedUsername) => {
    const session = readSession(data);
    if (!session.token) throw new Error("Không nhận được phiên đăng nhập.");
    if (isStaffRole(session.role)) {
      setStaffAccount(session.username || typedUsername || "");
      return;
    }
    persistSession(session);
    navigate(landingAfterLogin(session.role, from), { replace: true });
  };

  const reset = () => {
    setError("");
    setStaffAccount(null);
    setUnverified(null);
  };

  useEffect(() => {
    if (!googleEnabled) return undefined;
    let cancelled = false;
    loadGoogle()
      .then(() => {
        if (cancelled || !googleRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (resp) => {
            reset();
            if (!resp?.credential) {
              setError("Google không trả về thông tin đăng nhập.");
              return;
            }
            setLoading(true);
            try {
              const res = await authApi.googleLogin({ credential: resp.credential });
              finish(unwrapApiData(res.data, {}));
            } catch (err) {
              setError(errorMessage(err, "Đăng nhập Google thất bại."));
            } finally {
              setLoading(false);
            }
          },
        });
        window.google.accounts.id.renderButton(googleRef.current, {
          theme: "outline", size: "large", shape: "pill", text: "signin_with", locale: "vi", width: 300,
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // finish/reset chỉ dùng state setter và navigate ổn định
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleEnabled, clientId]);

  const submit = async (event) => {
    event.preventDefault();
    reset();
    setLoading(true);
    const username = form.username.trim();
    try {
      const res = await authApi.login({ username, password: form.password });
      rememberUser(remember, username);
      finish(unwrapApiData(res.data, {}), username);
    } catch (err) {
      const msg = errorMessage(err, "Sai tài khoản hoặc mật khẩu.");
      if (/chưa xác thực email/i.test(msg)) setUnverified(username);
      else setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="customer"
      heroTitle="Chào mừng trở lại"
      heroText="Đặt chỗ, nhận QR và theo dõi chuyến gửi xe của bạn."
      title="Đăng nhập"
      subtitle={from ? <>Tiếp tục tới <b>{from}</b> sau khi đăng nhập.</> : null}
      footer={
        <>
          <span>Chưa có tài khoản? <Link to="/register" state={{ from }}>Đăng ký</Link></span>
          <Link to="/">Về bản đồ</Link>
          <Link to={PORTAL_LOGIN} className="as-footer-staff">Nhân viên</Link>
        </>
      }
    >
      <Alert tone="ok">{notice}</Alert>
      <Alert>{error}</Alert>
      {unverified !== null && (
        <Alert tone="info">
          Tài khoản chưa xác thực email.{" "}
          <button type="button" className="as-link-btn" onClick={() => navigate("/verify-email", { state: { username: unverified, from, resend: true } })}>
            Xác thực ngay →
          </button>
        </Alert>
      )}
      {staffAccount !== null && (
        <Alert tone="info">
          Đây là tài khoản nội bộ{staffAccount ? <> (<b>{staffAccount}</b>)</> : null}.{" "}
          <button type="button" className="as-link-btn" onClick={() => navigate(PORTAL_LOGIN, { state: { username: staffAccount || form.username.trim() } })}>
            Mở cổng nội bộ →
          </button>
        </Alert>
      )}

      <form onSubmit={submit} className="as-form">
        <Field
          id="cl-username"
          label="Tên đăng nhập hoặc email"
          autoComplete="username"
          autoFocus={!form.username}
          required
          value={form.username}
          onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
        />
        <PasswordField
          id="cl-password"
          label="Mật khẩu"
          aside={<Link to="/forgot-password" className="as-link">Quên mật khẩu?</Link>}
          autoComplete="current-password"
          autoFocus={Boolean(form.username)}
          required
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
        />
        <label className="as-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Ghi nhớ tên đăng nhập
        </label>
        <Submit loading={loading} disabled={!form.username || !form.password} loadingText="Đang đăng nhập…">
          Đăng nhập
        </Submit>
      </form>

      {googleEnabled && (
        <>
          <div className="as-divider">hoặc</div>
          <div className="as-google" ref={googleRef} />
        </>
      )}
    </AuthShell>
  );
}
