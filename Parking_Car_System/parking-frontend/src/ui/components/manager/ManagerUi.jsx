// Bộ component cho trang quản lý bãi — vẽ bằng class .ad-* của cổng quản trị (assets/css/admin.css)
// để các trang manager trông giống admin mà không phải sửa từng trang.
import { Inbox } from "lucide-react";
import Dropdown from "../Dropdown";

const BADGE_TONE = {
  emerald: "green",
  amber: "amber",
  rose: "red",
  blue: "sky",
  violet: "violet",
  slate: "",
};

const KPI_TONE = {
  violet: "violet",
  blue: "sky",
  emerald: "green",
  amber: "amber",
  rose: "red",
  slate: "slate",
};

const cx = (...parts) => parts.filter(Boolean).join(" ");

export function ManagerPageHeader({ title, description, action }) {
  if (!title && !description && !action) {
    return null;
  }

  return (
    <header className="ad-head">
      <div>
        {title ? <h1>{title}</h1> : null}
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="ad-head-actions">{action}</div> : null}
    </header>
  );
}

export function ManagerStatsRow({ children }) {
  return <div className="ad-grid kpi">{children}</div>;
}

export function ManagerStatCard({ icon: Icon, label, value, hint, tone = "violet" }) {
  return (
    <div className="ad-card ad-kpi">
      <div className="ad-kpi-top">
        <span>{label}</span>
        {Icon ? (
          <span className={`ad-kpi-ic ${KPI_TONE[tone] || "violet"}`}>
            <Icon size={17} />
          </span>
        ) : null}
      </div>
      <div className="ad-kpi-val num">{value}</div>
      {hint ? <div className="ad-kpi-sub">{hint}</div> : null}
    </div>
  );
}

// Dải chỉ số nhỏ (4–6 ô) — cùng kiểu thẻ KPI của admin, tự chia cột theo bề rộng.
export function ManagerStatBar({ items }) {
  return (
    <div className="ad-statbar">
      {items.map((item) => {
        const Icon = item.icon;
        const Tag = item.onClick ? "button" : "div";
        return (
          <Tag
            key={item.label}
            type={item.onClick ? "button" : undefined}
            onClick={item.onClick}
            className={cx("ad-card ad-stat", item.onClick && "clickable")}
          >
            <div className="ad-stat-top">
              <span>{item.label}</span>
              {Icon ? (
                <span className={`ad-kpi-ic sm ${KPI_TONE[item.tone] || "slate"}`}>
                  <Icon size={14} />
                </span>
              ) : null}
            </div>
            <b className={cx("num", `tone-${KPI_TONE[item.tone] || "slate"}`)}>{item.value}</b>
            {item.hint ? <small>{item.hint}</small> : null}
          </Tag>
        );
      })}
    </div>
  );
}

export function ManagerSplitLayout({ form, content }) {
  return <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">{form}{content}</div>;
}

export function ManagerPanel({ title, subtitle, children, actions, className = "" }) {
  return (
    <section className={cx("ad-card", className)}>
      {title || subtitle || actions ? (
        <div className="ad-card-head">
          <div>
            {title ? <h2>{title}</h2> : null}
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {actions ? <div className="ad-card-actions">{actions}</div> : null}
        </div>
      ) : null}
      <div className="ad-card-body">{children}</div>
    </section>
  );
}

export function ManagerForm({ children, onSubmit }) {
  return (
    <form onSubmit={onSubmit} className="ad-form">
      {children}
    </form>
  );
}

export function ManagerField({ label, error, hint, children }) {
  return (
    <label className="ad-field">
      <span>{label}</span>
      {children}
      {error ? <small className="err">{error}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function ManagerInput({ className = "", ...props }) {
  return <input {...props} className={cx("ad-kin w-full", className)} />;
}

export function ManagerSelect({ className = "", ...props }) {
  return <Dropdown {...props} className={`full ${className}`} />;
}

export function ManagerTextarea({ className = "", ...props }) {
  return <textarea {...props} className={cx("ad-kin ad-kin-area w-full", className)} />;
}

export function ManagerPrimaryButton({ children, className = "", ...props }) {
  return (
    <button {...props} className={cx("ad-btn primary", className)}>
      {children}
    </button>
  );
}

export function ManagerSecondaryButton({ children, className = "", ...props }) {
  return (
    <button {...props} className={cx("ad-btn", className)}>
      {children}
    </button>
  );
}

export function ManagerStatusBadge({ children, tone = "slate" }) {
  return <span className={cx("ad-badge", BADGE_TONE[tone])}>{children}</span>;
}

export function ManagerDataTable({ columns, children, minRows = 0 }) {
  const rowCount = Array.isArray(children) ? children.filter(Boolean).length : (children ? 1 : 0);
  const fillerCount = Math.max(0, minRows - rowCount);

  return (
    <div className="ad-table-wrap">
      <table className="ad-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
          {Array.from({ length: fillerCount }, (_, index) => (
            <tr key={`filler-${index}`} aria-hidden="true" className="filler">
              <td colSpan={columns.length}>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ManagerRow({ children, onClick, active = false }) {
  return (
    <tr onClick={onClick} className={cx(onClick && "clickable", active && "on")}>
      {children}
    </tr>
  );
}

export function ManagerCell({ children, className = "" }) {
  return <td className={className}>{children}</td>;
}

export function ManagerEmptyState({ title, description, icon: Icon = Inbox }) {
  return (
    <div className="ad-empty">
      <Icon size={32} />
      <b>{title}</b>
      {description ? <div>{description}</div> : null}
    </div>
  );
}
