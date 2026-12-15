// Khung + bộ thành phần chung cho mọi trang xác thực (đăng nhập, đăng ký, OTP, quên mật khẩu).
// Hai biến thể màu: "portal" (nội bộ, tím → hồng) và "customer" (khách, xanh lá → xanh dương).
import { useEffect, useRef, useState } from "react";
import "../../assets/css/auth-shell.css";
import { passwordScore } from "./authKit";

const HERO = {
  portal: {
    tag: "Cổng vận hành",
    chips: [
      { key: "admin", label: "Quản trị" },
      { key: "manager", label: "Quản lý bãi" },
      { key: "staff", label: "Nhân viên cổng" },
    ],
  },
  customer: {
    tag: "Gửi xe thông minh",
    chips: [
      { key: "map", label: "Chọn ô trên bản đồ 3D" },
      { key: "qr", label: "QR vào bãi" },
      { key: "pay", label: "Thanh toán VNPay" },
    ],
  },
};

/** Khung 2 nửa: dải màu (tiêu đề + nhãn) và nửa trắng chứa form. */
export function AuthShell({ variant = "customer", heroTitle, heroText, title, subtitle, children, footer }) {
  const hero = HERO[variant] || HERO.customer;

  // Trang xác thực không hiện trợ lý chat.
  useEffect(() => {
    document.body.classList.add("as-page");
    return () => document.body.classList.remove("as-page");
  }, []);

  return (
    <div className={`as-root as-${variant}`}>
      <main className="as-card">
        <aside className="as-hero">
          <div className="as-brand">
            <span className="as-mark" aria-hidden="true">P</span>
            <span>
              <strong>ParkSmart</strong>
              <small>{hero.tag}</small>
            </span>
          </div>
          <div className="as-hero-body">
            <h1>{heroTitle}</h1>
            {heroText && <p>{heroText}</p>}
            <ul className="as-chips">
              {hero.chips.map((c) => <li key={c.key} className={`as-chip as-chip-${c.key}`}>{c.label}</li>)}
            </ul>
          </div>
        </aside>
        <section className="as-body" aria-labelledby="as-title">
          <h2 id="as-title">{title}</h2>
          {subtitle && <p className="as-sub">{subtitle}</p>}
          {children}
          {footer && <div className="as-footer">{footer}</div>}
        </section>
      </main>
    </div>
  );
}

export function Alert({ tone = "error", children }) {
  if (!children) return null;
  return <div className={`as-alert as-alert-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Field({ id, label, aside, hint, ...input }) {
  return (
    <div className="as-field">
      <div className="as-label-row">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <input id={id} {...input} />
      {hint && <small className="as-hint">{hint}</small>}
    </div>
  );
}

/** Ô mật khẩu: Hiện/Ẩn + cảnh báo đang bật Caps Lock. */
export function PasswordField({ id, label, aside, hint, ...input }) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const onKey = (e) => setCaps(Boolean(e.getModifierState && e.getModifierState("CapsLock")));
  return (
    <div className="as-field">
      <div className="as-label-row">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="as-pw">
        <input id={id} type={show ? "text" : "password"} onKeyUp={onKey} onKeyDown={onKey} {...input} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
          {show ? "Ẩn" : "Hiện"}
        </button>
      </div>
      {caps && <small className="as-hint as-hint-warn">Caps Lock đang bật</small>}
      {!caps && hint && <small className="as-hint">{hint}</small>}
    </div>
  );
}

const STRENGTH = ["Quá ngắn", "Yếu", "Tạm được", "Khá", "Mạnh"];

export function StrengthMeter({ password }) {
  if (!password) return null;
  const score = passwordScore(password);
  return (
    <div className="as-strength" aria-live="polite">
      <div className="as-strength-bars">
        {[1, 2, 3, 4].map((i) => <span key={i} className={i <= score ? `on s${score}` : ""} />)}
      </div>
      <small>{STRENGTH[score]}</small>
    </div>
  );
}

/** Ô nhập OTP 6 số: tự nhảy ô, dán cả mã, Backspace lùi ô. */
export function OtpInput({ value, onChange, length = 6, disabled }) {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] || "");
  const setAt = (i, d) => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join("").slice(0, length));
  };
  return (
    <div className="as-otp" role="group" aria-label="Mã OTP">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Số thứ ${i + 1}`}
          maxLength={1}
          disabled={disabled}
          value={d}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (!v) return setAt(i, "");
            setAt(i, v[v.length - 1]);
            if (i < length - 1) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
            if (!v) return;
            e.preventDefault();
            onChange(v);
            refs.current[Math.min(v.length, length - 1)]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function Submit({ loading, disabled, children, loadingText = "Đang xử lý…" }) {
  return (
    <button type="submit" className="as-submit" disabled={loading || disabled}>
      {loading ? loadingText : children}
    </button>
  );
}

