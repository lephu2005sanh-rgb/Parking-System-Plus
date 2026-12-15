import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { systemConfigApi } from "../../api/admin/systemConfigApi";
import { useToast } from "../../ui/components/Toast";
import { getUserId } from "../../utils/auth";
import { Alert, Card, Empty, PageHead } from "../AdminUi";
import { apiError, fmtDateTime, matches, unwrap } from "../adminKit";

// Tên dễ đọc + nhóm cho các khoá đã biết; khoá lạ vẫn hiển thị ở nhóm "Khác".
const KNOWN = {
  BOOKING_MIN_ADVANCE_MINUTES: { group: "Đặt chỗ", label: "Đặt trước tối thiểu", unit: "phút" },
  BOOKING_EXPIRE_AFTER_START: { group: "Đặt chỗ", label: "Giữ chỗ sau giờ bắt đầu", unit: "phút" },
  BOOKING_CANCEL_WINDOW_MINUTES: { group: "Đặt chỗ", label: "Cửa sổ huỷ (cách tính cũ)", unit: "phút" },
  QR_EXPIRE_BUFFER_MINUTES: { group: "Cổng & QR", label: "QR còn hiệu lực thêm", unit: "phút" },
  GRACE_PERIOD_MINUTES: { group: "Tính phí", label: "Miễn phí ban đầu", unit: "phút" },
  BILLING_BLOCK_MINUTES: { group: "Tính phí", label: "Block tính tiền", unit: "phút" },
};
const GROUP_ORDER = ["Đặt chỗ", "Cổng & QR", "Tính phí", "Khác"];

const isNumeric = (v) => /^-?\d+(\.\d+)?$/.test(String(v ?? "").trim());

export default function AdminSystemConfig({ embedded = false }) {
  const toast = useToast();
  const [configs, setConfigs] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    systemConfigApi.getAll()
      .then((data) => {
        if (!alive) return;
        const list = unwrap(data.data, []);
        setConfigs(list);
        setDrafts(Object.fromEntries(list.map((c) => [c.configId, String(c.configValue ?? "")])));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được cấu hình")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };


  const changed = configs.filter((c) => drafts[c.configId] !== String(c.configValue ?? ""));
  const invalid = changed.filter((c) => isNumeric(c.configValue) && !isNumeric(drafts[c.configId]));

  const groups = useMemo(() => {
    const out = {};
    configs
      .filter((c) => matches([c.configKey, c.description, KNOWN[c.configKey]?.label], query))
      .forEach((c) => {
        const g = KNOWN[c.configKey]?.group || "Khác";
        (out[g] = out[g] || []).push(c);
      });
    return GROUP_ORDER.filter((g) => out[g]).map((g) => [g, out[g]]);
  }, [configs, query]);

  async function saveAll() {
    const userId = getUserId();
    if (!userId) {
      toast.error("Phiên đăng nhập đã hết, vui lòng đăng nhập lại.");
      return;
    }
    setSaving(true);
    const results = await Promise.allSettled(
      changed.map((c) =>
        systemConfigApi.update(
          c.configId,
          { configKey: c.configKey, configValue: drafts[c.configId].trim(), description: c.description || "" },
          userId
        )
      )
    );
    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length) toast.error(`${failed.length} cấu hình lưu thất bại: ${apiError(failed[0].reason)}`);
    else toast.success(`Đã lưu ${changed.length} cấu hình`);
    setSaving(false);
    reload();
  }

  return (
    <>
      {embedded ? (
        <div className="ad-subhead">
          <p>Thời hạn đặt chỗ, QR, miễn phí ban đầu, block tính tiền — áp dụng cho mọi bãi.</p>
          <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại thông số" disabled={loading || saving}>
            <RefreshCw size={16} />
          </button>
        </div>
      ) : (
        <PageHead title="Cấu hình hệ thống" subtitle="Thông số vận hành dùng chung cho mọi bãi xe">
          <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading || saving}>
            <RefreshCw size={16} />
          </button>
        </PageHead>
      )}

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      <Card bodyClass={false}>
        <div className="ad-toolbar">
          <div className="ad-search">
            <Search size={16} />
            <input className="ad-input" placeholder="Tìm cấu hình…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm cấu hình" />
          </div>
          <span className="ad-muted" style={{ marginLeft: "auto", fontSize: 12.5 }}>{configs.length} cấu hình</span>
        </div>

        {loading && !configs.length ? (
          <div style={{ padding: 18 }}><div className="ad-skel" style={{ height: 180 }} /></div>
        ) : groups.length ? (
          groups.map(([group, items]) => (
            <div key={group}>
              <div className="ad-day">{group}</div>
              {items.map((c) => {
                const meta = KNOWN[c.configKey];
                const value = drafts[c.configId] ?? "";
                const dirty = value !== String(c.configValue ?? "");
                const bad = dirty && isNumeric(c.configValue) && !isNumeric(value);
                return (
                  <div key={c.configId} className={`ad-cfg ${dirty ? "dirty" : ""}`}>
                    <div style={{ minWidth: 0 }}>
                      <b>{meta?.label || c.configKey}</b>
                      <p>{c.description || "—"}</p>
                      <p className="ad-mono">
                        {c.configKey}
                        {c.updatedAt && <> · sửa {fmtDateTime(c.updatedAt)}</>}
                      </p>
                    </div>
                    <div className={meta?.unit ? "ad-unit" : ""}>
                      <input
                        className="ad-input num"
                        value={value}
                        inputMode={isNumeric(c.configValue) ? "numeric" : "text"}
                        onChange={(e) => setDrafts((d) => ({ ...d, [c.configId]: e.target.value }))}
                        aria-label={meta?.label || c.configKey}
                        aria-invalid={bad}
                        style={bad ? { borderColor: "var(--ad-bad)" } : undefined}
                      />
                      {meta?.unit && <i>{meta.unit}</i>}
                    </div>
                    <div style={{ width: 70, textAlign: "right" }}>
                      {dirty && (
                        <button
                          type="button"
                          className="ad-btn sm ghost"
                          onClick={() => setDrafts((d) => ({ ...d, [c.configId]: String(c.configValue ?? "") }))}
                        >
                          Hoàn tác
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        ) : (
          <Empty icon={SlidersHorizontal} title="Không có cấu hình phù hợp" />
        )}
      </Card>

      {changed.length > 0 && (
        <div className="ad-savebar" role="region" aria-label="Lưu thay đổi">
          <span>
            {changed.length} thay đổi chưa lưu{invalid.length ? ` · ${invalid.length} giá trị phải là số` : ""}
          </span>
          <button type="button" className="ad-btn" onClick={() => setDrafts(Object.fromEntries(configs.map((c) => [c.configId, String(c.configValue ?? "")])))} disabled={saving}>
            Bỏ hết
          </button>
          <button type="button" className="ad-btn primary" onClick={saveAll} disabled={saving || invalid.length > 0}>
            {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </button>
        </div>
      )}
    </>
  );
}
