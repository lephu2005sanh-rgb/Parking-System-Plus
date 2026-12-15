import { useEffect, useMemo, useState } from "react";
import { Activity, Download, KeyRound, LogIn, LogOut, Pencil, Plus, RefreshCw, Search, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import { activityLogApi } from "../../api/admin/activityLogApi";
import { Alert, Badge, Card, Chips, Empty, PageHead, Segmented } from "../AdminUi";
import { apiError, dayLabel, fmtDateTime, fmtTime, matches, toDate, unwrap } from "../adminKit";
import Dropdown from "../../ui/components/Dropdown";

const STEP = 50;
const RANGES = [
  { value: "1", label: "Hôm nay" },
  { value: "7", label: "7 ngày" },
  { value: "30", label: "30 ngày" },
  { value: "all", label: "Tất cả" },
];

const TYPE_META = {
  LOGIN: { label: "Đăng nhập", icon: LogIn, tone: "green" },
  LOGOUT: { label: "Đăng xuất", icon: LogOut, tone: "" },
  CREATE: { label: "Tạo mới", icon: Plus, tone: "indigo" },
  UPDATE: { label: "Cập nhật", icon: Pencil, tone: "violet" },
  DELETE: { label: "Xoá", icon: Trash2, tone: "red" },
  PASSWORD: { label: "Mật khẩu", icon: KeyRound, tone: "amber" },
  SECURITY: { label: "Bảo mật", icon: ShieldAlert, tone: "red" },
  USER_STATUS_CHANGE: { label: "Đổi trạng thái", icon: ShieldAlert, tone: "amber" },
  USER_ROLE_CHANGE: { label: "Đổi vai trò", icon: KeyRound, tone: "violet" },
  STAFF_CREATED: { label: "Tạo nhân viên", icon: UserPlus, tone: "indigo" },
  ASSIGN_BUILDING: { label: "Gán bãi xe", icon: Pencil, tone: "sky" },
};
const typeMeta = (t) => TYPE_META[String(t || "").toUpperCase()] || { label: t || "Khác", icon: Activity, tone: "sky" };
const TONE_BG = { green: "ad-ok-soft", indigo: "ad-brand-soft", red: "ad-bad-soft", amber: "ad-warn-soft", sky: "ad-info-soft", violet: "ad-brand-soft", "": "ad-line-2" };
const TONE_FG = { green: "ad-ok", indigo: "ad-brand", red: "ad-bad", amber: "ad-warn", sky: "ad-info", violet: "ad-brand-2", "": "ad-ink-3" };

function toCsv(rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Thời gian", "Người dùng", "Loại", "Hành động", "IP"];
  const body = rows.map((l) => [fmtDateTime(l.createdAt), l.username || l.userId, l.actionType, l.action, l.ipAddress].map(esc).join(","));
  return "﻿" + [head.map(esc).join(","), ...body].join("\n");
}

export default function AdminActivityLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("ALL");
  const [user, setUser] = useState("ALL");
  const [range, setRange] = useState("7");
  const [limit, setLimit] = useState(STEP);

  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    activityLogApi.getAll()
      .then((data) => {
        if (!alive) return;
        const list = unwrap(data.data, []);
        list.sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
        setLogs(list);
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được nhật ký")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };


  const types = useMemo(() => {
    const c = {};
    logs.forEach((l) => { c[l.actionType] = (c[l.actionType] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [logs]);
  const usernames = useMemo(() => [...new Set(logs.map((l) => l.username).filter(Boolean))].sort(), [logs]);

  const filtered = useMemo(() => {
    const since = range === "all" ? 0 : (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (Number(range) - 1));
      return d.getTime();
    })();
    return logs.filter(
      (l) =>
        (type === "ALL" || l.actionType === type) &&
        (user === "ALL" || l.username === user) &&
        (toDate(l.createdAt)?.getTime() || 0) >= since &&
        matches([l.username, l.action, l.actionType, l.ipAddress], query)
    );
  }, [logs, type, user, range, query]);

  const shown = filtered.slice(0, limit);
  const days = useMemo(() => {
    const out = [];
    shown.forEach((l) => {
      const label = dayLabel(l.createdAt);
      if (!out.length || out[out.length - 1][0] !== label) out.push([label, []]);
      out[out.length - 1][1].push(l);
    });
    return out;
  }, [shown]);

  function exportCsv() {
    const blob = new Blob([toCsv(filtered)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `nhat-ky-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const typeOptions = [
    { value: "ALL", label: "Tất cả", count: logs.length },
    ...types.map(([t, n]) => ({ value: t, label: typeMeta(t).label, count: n })),
  ];
  const resetLimit = (fn) => (v) => { fn(v); setLimit(STEP); };

  return (
    <>
      <PageHead title="Nhật ký hoạt động" subtitle="Ai đã làm gì, lúc nào, từ đâu">
        <Segmented options={RANGES} value={range} onChange={resetLimit(setRange)} label="Khoảng thời gian" />
        <button type="button" className="ad-btn" onClick={exportCsv} disabled={!filtered.length}>
          <Download size={15} /> Xuất CSV
        </button>
        <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} />
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      <Card bodyClass={false}>
        <div className="ad-toolbar">
          <div className="ad-search">
            <Search size={16} />
            <input className="ad-input" placeholder="Tìm nội dung, IP…" value={query} onChange={(e) => resetLimit(setQuery)(e.target.value)} aria-label="Tìm nhật ký" />
          </div>
          <Chips options={typeOptions} value={type} onChange={resetLimit(setType)} label="Lọc loại hành động" />
          <Dropdown value={user} onChange={(e) => resetLimit(setUser)(e.target.value)} aria-label="Lọc người dùng" style={{ marginLeft: "auto" }}>
            <option value="ALL">Mọi người dùng</option>
            {usernames.map((u) => <option key={u} value={u}>{u}</option>)}
          </Dropdown>
        </div>

        {loading && !logs.length ? (
          <div style={{ padding: 18 }}><div className="ad-skel" style={{ height: 240 }} /></div>
        ) : days.length ? (
          days.map(([label, items]) => (
            <div key={label}>
              <div className="ad-day">{label} · {items.length}</div>
              {items.map((l) => {
                const m = typeMeta(l.actionType);
                const Icon = m.icon;
                return (
                  <div key={l.logId} className="ad-log">
                    <time dateTime={String(l.createdAt)} title={fmtDateTime(l.createdAt)}>{fmtTime(l.createdAt)}</time>
                    <span className="ad-log-ic" style={{ background: `var(--${TONE_BG[m.tone]})`, color: `var(--${TONE_FG[m.tone]})` }}>
                      <Icon size={15} />
                    </span>
                    <p title={l.action}>
                      <b>{l.username || `#${l.userId}`}</b> <span className="ad-muted">·</span> {l.action || m.label}
                    </p>
                    <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <Badge tone={m.tone}>{m.label}</Badge>
                      <span className="ad-mono ad-muted">{l.ipAddress || ""}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          ))
        ) : (
          <Empty icon={Activity} title="Không có hoạt động phù hợp">Thử mở rộng khoảng thời gian hoặc bỏ bộ lọc.</Empty>
        )}

        <div className="ad-table-foot">
          <span>Hiển thị {shown.length} / {filtered.length} bản ghi</span>
          {filtered.length > shown.length && (
            <button type="button" className="ad-btn sm" onClick={() => setLimit((n) => n + STEP)}>Tải thêm</button>
          )}
        </div>
      </Card>
    </>
  );
}
