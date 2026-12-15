import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth/authApi";
import { unwrapApiData } from "../../utils/api";
import { landingAfterLogin, persistSession, readSession } from "../../utils/authSession";
import { Alert, AuthShell, Field, OtpInput, Submit } from "./AuthShell";
import { errorMessage, useCountdown } from "./authKit";

const RESEND_SECONDS = 60;

/** Xác thực email bằng OTP 6 số → đăng nhập luôn. */
export default function VerifyEmailPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const from = state?.from;
  const [username, setUsername] = useState(state?.username || "");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [left, setLeft] = useCountdown(state?.username && !state?.resend ? RESEND_SECONDS : 0);
  const autoResent = useRef(false);

  const verify = async (code) => {
    if (!username.trim() || code.length !== 6) return;
    setLoading(true);
    setError("");
    try {
      const res = await authApi.verifyEmail({ username: username.trim(), otp: code });
      const session = readSession(unwrapApiData(res.data, {}));
      if (session.token) {
        persistSession(session);
        navigate(landingAfterLogin(session.role, from), { replace: true });
      } else {
        navigate("/login", { replace: true, state: { username: username.trim(), notice: "Email đã xác thực, mời bạn đăng nhập.", from } });
      }
    } catch (err) {
      setError(errorMessage(err, "Mã không đúng hoặc đã hết hạn."));
      setOtp("");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (!username.trim() || left > 0) return;
    setError("");
    setInfo("");
    try {
      await authApi.resendVerification({ username: username.trim() });
      setInfo("Đã gửi lại mã mới, kiểm tra hộp thư (cả mục Spam).");
      setLeft(RESEND_SECONDS);
    } catch (err) {
      setError(errorMessage(err, "Không gửi lại được mã."));
    }
  };

  // Đến từ trang đăng nhập (tài khoản chưa xác thực) → gửi mã mới ngay.
  useEffect(() => {
    if (state?.resend && state?.username && !autoResent.current) {
      autoResent.current = true;
      resend();
    }
    // chỉ chạy 1 lần khi mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (v) => {
    setOtp(v);
    if (v.length === 6) verify(v);
  };

  return (
    <AuthShell
      variant="customer"
      heroTitle="Xác thực email"
      heroText="Bước cuối để kích hoạt tài khoản."
      title="Nhập mã xác thực"
      subtitle={state?.email ? <>Mã 6 số đã gửi tới <b>{state.email}</b>.</> : "Nhập mã 6 số trong email chúng tôi gửi."}
      footer={<span>Sai email? <Link to="/register" state={{ from }}>Đăng ký lại</Link></span>}
    >
      <Alert>{error}</Alert>
      <Alert tone="ok">{info}</Alert>
      {state?.devOtp && <Alert tone="info">Mã thử (môi trường dev): <span className="as-devotp">{state.devOtp}</span></Alert>}
      <form onSubmit={(e) => { e.preventDefault(); verify(otp); }} className="as-form">
        {!state?.username && (
          <Field id="ve-username" label="Tên đăng nhập" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
        )}
        <OtpInput value={otp} onChange={change} disabled={loading} />
        <Submit loading={loading} disabled={otp.length !== 6 || !username.trim()} loadingText="Đang xác thực…">Xác thực</Submit>
        <div style={{ textAlign: "center" }}>
          <button type="button" className="as-link-btn" onClick={resend} disabled={left > 0 || !username.trim()}>
            {left > 0 ? `Gửi lại mã sau ${left}s` : "Gửi lại mã"}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
