import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth/authApi";
import { CUSTOMER_LOGIN, PORTAL_LOGIN } from "../../utils/authSession";
import { Alert, AuthShell, Field, OtpInput, PasswordField, StrengthMeter, Submit } from "./AuthShell";
import { errorMessage, useCountdown } from "./authKit";

const RESEND_SECONDS = 60;

/**
 * Quên mật khẩu 2 bước: email → (OTP + mật khẩu mới). Dùng cho cả cổng khách và cổng nội bộ;
 * xong thì quay về đúng trang đăng nhập của cổng đó.
 */
export default function ForgotPasswordPage({ variant = "customer" }) {
  const navigate = useNavigate();
  const loginPath = variant === "portal" ? PORTAL_LOGIN : CUSTOMER_LOGIN;
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [left, setLeft] = useCountdown(0);

  const sendCode = async (event) => {
    event?.preventDefault();
    if (!email.trim() || left > 0) return;
    setLoading(true);
    setError("");
    setInfo("");
    try {
      await authApi.forgotPassword({ email: email.trim() });
      setStep("reset");
      setLeft(RESEND_SECONDS);
      setInfo(event ? "" : "Đã gửi lại mã mới.");
    } catch (err) {
      setError(errorMessage(err, "Không gửi được mã, kiểm tra lại email."));
    } finally {
      setLoading(false);
    }
  };

  const reset = async (event) => {
    event.preventDefault();
    if (otp.length !== 6 || pw.length < 6 || pw !== confirm) return;
    setLoading(true);
    setError("");
    try {
      await authApi.resetPassword({ email: email.trim(), otp, newPassword: pw, confirmPassword: confirm });
      setStep("done");
    } catch (err) {
      setError(errorMessage(err, "Không đặt lại được mật khẩu."));
    } finally {
      setLoading(false);
    }
  };

  const portal = variant === "portal";
  const titles = {
    email: ["Quên mật khẩu", "Nhập email của tài khoản, chúng tôi sẽ gửi mã 6 số để đặt lại mật khẩu."],
    reset: ["Đặt mật khẩu mới", <>Mã đã gửi tới <b>{email}</b>. Mã có hiệu lực trong ít phút.</>],
    done: ["Hoàn tất", null],
  }[step];

  return (
    <AuthShell
      variant={variant}
      heroTitle={portal ? "Khôi phục truy cập" : "Lấy lại mật khẩu"}
      heroText={portal ? "Đặt lại mật khẩu tài khoản nội bộ qua email." : "Chỉ mất một phút qua email của bạn."}
      title={titles[0]}
      subtitle={titles[1]}
      footer={step !== "done" && <Link to={loginPath}>← Quay lại đăng nhập</Link>}
    >
      <Alert>{error}</Alert>
      <Alert tone="ok">{info}</Alert>

      {step === "email" && (
        <form onSubmit={sendCode} className="as-form">
          <Field id="fp-email" label="Email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Submit loading={loading} disabled={!email.trim()} loadingText="Đang gửi mã…">Gửi mã</Submit>
        </form>
      )}

      {step === "reset" && (
        <form onSubmit={reset} className="as-form">
          <OtpInput value={otp} onChange={setOtp} disabled={loading} />
          <PasswordField id="fp-new" label="Mật khẩu mới" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} hint="Tối thiểu 6 ký tự" />
          <StrengthMeter password={pw} />
          <PasswordField
            id="fp-confirm"
            label="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            hint={confirm && pw !== confirm ? "Mật khẩu nhập lại chưa khớp" : null}
          />
          <Submit loading={loading} disabled={otp.length !== 6 || pw.length < 6 || pw !== confirm} loadingText="Đang lưu…">
            Đặt lại mật khẩu
          </Submit>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button type="button" className="as-link-btn" onClick={() => { setStep("email"); setOtp(""); setInfo(""); }}>Đổi email</button>
            <button type="button" className="as-link-btn" onClick={() => sendCode()} disabled={left > 0 || loading}>
              {left > 0 ? `Gửi lại mã sau ${left}s` : "Gửi lại mã"}
            </button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div className="as-done">
          <span className="as-done-icon" aria-hidden="true">✓</span>
          <p style={{ margin: 0 }}>Mật khẩu đã được đặt lại. Đăng nhập bằng mật khẩu mới nhé.</p>
          <button
            type="button"
            className="as-submit"
            style={{ width: "100%" }}
            onClick={() => navigate(loginPath, { state: { notice: "Đã đặt lại mật khẩu, mời đăng nhập." } })}
          >
            Đăng nhập
          </button>
        </div>
      )}
    </AuthShell>
  );
}
