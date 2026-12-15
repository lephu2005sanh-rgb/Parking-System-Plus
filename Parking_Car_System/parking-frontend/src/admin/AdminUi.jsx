// Bộ component giao diện admin (dùng class .ad-* trong assets/css/admin.css).
import { useEffect } from "react";
import { AlertTriangle, Info, Inbox, X } from "lucide-react";
import Dropdown from "../ui/components/Dropdown";

export function PageHead({ title, subtitle, children }) {
  return (
    <header className="ad-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="ad-head-actions">{children}</div>}
    </header>
  );
}

export function Card({ title, subtitle, action, children, bodyClass = "ad-card-body", className = "" }) {
  return (
    <section className={`ad-card ${className}`}>
      {(title || action) && (
        <div className="ad-card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {bodyClass === false ? children : <div className={bodyClass}>{children}</div>}
    </section>
  );
}

export function Kpi({ label, value, sub, icon: Icon, tone = "indigo", loading }) {
  return (
    <div className="ad-card ad-kpi">
      <div className="ad-kpi-top">
        <span>{label}</span>
        {Icon && (
          <span className={`ad-kpi-ic ${tone}`}>
            <Icon size={17} />
          </span>
        )}
      </div>
      {loading ? (
        <div className="ad-skel" style={{ height: 28, width: "60%" }} />
      ) : (
        <div className="ad-kpi-val num">{value}</div>
      )}
      {sub && <div className="ad-kpi-sub">{sub}</div>}
    </div>
  );
}

export function Badge({ tone = "", dot, children }) {
  return <span className={`ad-badge ${tone} ${dot ? "dot" : ""}`}>{children}</span>;
}

export function Avatar({ text }) {
  return <span className="ad-avatar">{text}</span>;
}

export function Bar({ value, plain }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const tone = plain ? "" : pct >= 90 ? "bad" : pct >= 70 ? "warn" : "";
  return (
    <div className={`ad-bar ${tone}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title = "Chưa có dữ liệu", children }) {
  return (
    <div className="ad-empty">
      <Icon size={36} />
      <b>{title}</b>
      {children && <div>{children}</div>}
    </div>
  );
}

export function Alert({ tone = "error", children }) {
  const Icon = tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`ad-alert ${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon size={16} />
      <div>{children}</div>
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 4 }) {
  return Array.from({ length: rows }, (_, r) => (
    <tr key={r}>
      {Array.from({ length: cols }, (_, c) => (
        <td key={c}>
          <div className="ad-skel" style={{ height: 14, width: c === 0 ? "70%" : "50%" }} />
        </td>
      ))}
    </tr>
  ));
}

export function Chips({ options, value, onChange, label }) {
  return (
    <div className="ad-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`ad-chip ${value === o.value ? "on" : ""}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count != null && <i>{o.count}</i>}
        </button>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="ad-seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? "on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`ad-switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    />
  );
}

export function Select({ className = "", children, ...props }) {
  return (
    <Dropdown className={className} {...props}>
      {children}
    </Dropdown>
  );
}

export function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={`ad-field ${className}`}>
      <span>{label}</span>
      {children}
      {error ? <small className="err">{error}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function Drawer({ open, title, subtitle, onClose, footer, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      <div className="ad-overlay" onClick={onClose} />
      <aside className="ad-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ad-drawer-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="ad-btn ghost icon" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="ad-drawer-body">{children}</div>
        {footer && <div className="ad-drawer-foot">{footer}</div>}
      </aside>
    </>
  );
}
