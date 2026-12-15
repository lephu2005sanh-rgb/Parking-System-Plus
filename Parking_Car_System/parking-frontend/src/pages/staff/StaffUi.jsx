// Bộ component cho trang nhân viên — dùng chung kiểu .ad-* với cổng quản trị / quản lý
// (assets/css/admin.css), giữ nguyên tên + props cũ để các trang không phải đổi.
import { CheckCircle2, Inbox } from "lucide-react";
import Dropdown from "../../ui/components/Dropdown";
import {
  ManagerPageHeader,
  ManagerStatBar,
  ManagerStatCard,
  ManagerStatusBadge,
} from "../../ui/components/manager/ManagerUi";

const cx = (...parts) => parts.filter(Boolean).join(" ");

export const StaffPageHeader = ManagerPageHeader;

export function StaffPageSection({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={cx("ad-card", className)}>
      {title || subtitle || action ? (
        <div className="ad-card-head">
          <div>
            {title ? <h2>{title}</h2> : null}
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {action ? <div className="ad-card-actions">{action}</div> : null}
        </div>
      ) : null}
      <div className="ad-card-body">{children}</div>
    </section>
  );
}

export function StaffStatCard({ onClick, ...props }) {
  if (!onClick) return <ManagerStatCard {...props} />;
  return (
    <button type="button" onClick={onClick} className="ad-card-btn">
      <ManagerStatCard {...props} />
    </button>
  );
}

export const StaffStatBar = ManagerStatBar;

export const StaffStatusBadge = ManagerStatusBadge;

export function StaffInput({ className = "", ...props }) {
  return <input {...props} className={cx("ad-kin w-full", className)} />;
}

export function StaffSelect({ className = "", ...props }) {
  return <Dropdown {...props} className={`full ${className}`} />;
}

export function StaffTextarea({ className = "", ...props }) {
  return <textarea {...props} className={cx("ad-kin ad-kin-area w-full", className)} />;
}

export function StaffField({ label, children, hint }) {
  return (
    <label className="ad-field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function StaffPrimaryButton({ children, className = "", ...props }) {
  return (
    <button {...props} className={cx("ad-btn primary", className)}>
      {children}
    </button>
  );
}

export function StaffSecondaryButton({ children, className = "", ...props }) {
  return (
    <button {...props} className={cx("ad-btn", className)}>
      {children}
    </button>
  );
}

export function StaffEmptyState({ title, description, tone = "neutral" }) {
  const Icon = tone === "success" ? CheckCircle2 : Inbox;
  return (
    <div className={cx("ad-empty", tone === "success" && "ok")}>
      <Icon size={32} />
      <b>{title}</b>
      {description ? <div>{description}</div> : null}
    </div>
  );
}
