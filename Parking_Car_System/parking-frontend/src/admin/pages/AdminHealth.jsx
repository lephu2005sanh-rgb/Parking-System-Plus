import { useEffect, useState } from "react";
import { Cpu, Database, HardDrive, Mail, MessageSquare, RefreshCw, ScanLine, CalendarDays, CreditCard, Timer } from "lucide-react";
import { opsApi } from "../../api/admin/opsApi";
import { Alert, Badge, Bar, Card, Empty, PageHead, Switch } from "../AdminUi";
import { apiError, fmtDateTime, timeAgo, unwrap } from "../adminKit";
import { HEALTH_META, OVERALL_META, duration, mb } from "../opsKit";

const ICONS = { database: Database, mail: Mail, ocr: ScanLine, chat: MessageSquare, vnpay: CreditCard, google: CalendarDays, storage: HardDrive };
const REFRESH_MS = 30_000;

function every(seconds) {
  if (!seconds) return "—";
  return seconds >= 60 ? `${Math.round(seconds / 60)} phút/lần` : `${seconds} giây/lần`;
}

export default function AdminHealth() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);
  const [tick, setTick] = useState({ n: 0, force: false });

  useEffect(() => {
    let alive = true;
    opsApi
      .health(tick.force)
      .then((r) => {
        if (!alive) return;
        setData(unwrap(r.data, null));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không lấy được tình trạng hệ thống")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  useEffect(() => {
    if (!auto) return undefined;
    const id = setInterval(() => setTick((t) => ({ n: t.n + 1, force: false })), REFRESH_MS);
    return () => clearInterval(id);
  }, [auto]);

  const checkNow = () => {
    setLoading(true);
    setTick((t) => ({ n: t.n + 1, force: true }));
  };

  const overall = OVERALL_META[data?.status] || OVERALL_META.UNKNOWN;
  const rt = data?.runtime;
  const problems = (data?.components || []).filter((c) => c.status === "DOWN" || c.status === "WARN");
  const badJobs = (data?.jobs || []).filter((j) => j.status !== "UP");

  return (
    <>
      <PageHead title="Tình trạng hệ thống" subtitle="Các dịch vụ, tích hợp và job nền mà hệ thống phụ thuộc">
        <label className="ad-inline">
          <Switch checked={auto} onChange={setAuto} label="Tự làm mới" />
          Tự làm mới 30s
        </label>
        <button type="button" className="ad-btn" onClick={checkNow} disabled={loading}>
          <RefreshCw size={15} className={loading ? "ad-spin" : ""} /> Kiểm tra ngay
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      {!data && loading ? (
        <Card><div className="ad-skel" style={{ height: 260 }} /></Card>
      ) : data ? (
        <div className="ad-stack">
          <div className={`ad-banner ${overall.tone}`}>
            <span className="ad-pulse" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{overall.label}</b>
              <p>
                {problems.length || badJobs.length
                  ? [
                      problems.length ? `${problems.length} thành phần cần chú ý: ${problems.map((p) => p.name).join(", ")}` : "",
                      badJobs.length ? `${badJobs.length} job nền bất thường` : "",
                    ].filter(Boolean).join(" · ")
                  : "Mọi thành phần đang hoạt động bình thường."}
              </p>
            </div>
            <div className="ad-banner-meta">
              <span>Kiểm tra lúc {fmtDateTime(data.checkedAt)}</span>
              {rt && <span>Đã chạy liên tục {duration(rt.uptimeSeconds)}</span>}
            </div>
          </div>

          <div className="ad-health-grid">
            {data.components.map((c) => {
              const m = HEALTH_META[c.status] || HEALTH_META.DISABLED;
              const Icon = ICONS[c.key] || Cpu;
              return (
                <div key={c.key} className={`ad-card ad-comp ${m.tone}`}>
                  <div className="ad-comp-top">
                    <span className={`ad-kpi-ic ${m.icon}`}><Icon size={17} /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{c.name}</b>
                      <small>{c.group} · {c.critical ? "Bắt buộc" : "Tuỳ chọn"}</small>
                    </div>
                    <Badge tone={m.tone} dot>{m.label}</Badge>
                  </div>
                  <p title={c.detail}>{c.detail}</p>
                  {c.latencyMs != null && <small className="ad-muted num">Phản hồi {c.latencyMs} ms</small>}
                </div>
              );
            })}
          </div>

          <div className="ad-grid two" style={{ alignItems: "start" }}>
            <Card title="Job chạy nền" subtitle="Các tác vụ định kỳ: huỷ booking quá hạn, hoàn tiền, chấm công, đẩy dữ liệu realtime" bodyClass={false}>
              {data.jobs.length ? (
                <div className="ad-table-wrap" style={{ marginTop: 12 }}>
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th>Job</th>
                        <th>Trạng thái</th>
                        <th>Chu kỳ</th>
                        <th>Lần gần nhất</th>
                        <th className="right">Số lần / lỗi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.jobs.map((j) => {
                        const m = HEALTH_META[j.status] || HEALTH_META.DISABLED;
                        return (
                          <tr key={j.key}>
                            <td>
                              <div className="ad-cell-title">{j.label}</div>
                              {j.lastError && <div className="ad-err-line" title={j.lastError}>{j.lastError}</div>}
                            </td>
                            <td><Badge tone={m.tone} dot>{j.running ? "Đang chạy" : m.label}</Badge></td>
                            <td className="ad-muted nowrap">{every(j.intervalSeconds)}</td>
                            <td className="ad-muted nowrap">
                              {j.lastFinish ? `${timeAgo(j.lastFinish)} · ${j.lastDurationMs ?? 0} ms` : "Chưa chạy"}
                            </td>
                            <td className="right num">
                              {j.runs}
                              <span className={j.failures ? "" : "ad-muted"} style={j.failures ? { color: "var(--ad-bad)", fontWeight: 600 } : undefined}> / {j.failures}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty icon={Timer} title="Chưa ghi nhận job nào" />
              )}
            </Card>

            {rt && (
              <Card title="Máy chủ ứng dụng" subtitle={`Java ${rt.javaVersion} · ${rt.processors} CPU`}>
                <div className="ad-rt">
                  <div>
                    <span>Bộ nhớ heap</span>
                    <b className="num">{mb(rt.heapUsed)} / {mb(rt.heapMax)}</b>
                    <Bar value={rt.heapMax ? (rt.heapUsed / rt.heapMax) * 100 : 0} />
                  </div>
                  <div>
                    <span>Kết nối CSDL</span>
                    <b className="num">{rt.dbPool?.active ?? 0} đang dùng · {rt.dbPool?.idle ?? 0} rảnh / {rt.dbPool?.max ?? "—"}</b>
                    <Bar value={rt.dbPool?.max ? ((rt.dbPool.active || 0) / rt.dbPool.max) * 100 : 0} />
                    {rt.dbPool?.waiting > 0 && <small style={{ color: "var(--ad-bad)" }}>{rt.dbPool.waiting} yêu cầu đang chờ kết nối</small>}
                  </div>
                  <div>
                    <span>Ổ đĩa</span>
                    <b className="num">Trống {mb(rt.diskFree, true)} / {mb(rt.diskTotal, true)}</b>
                    <Bar value={rt.diskTotal ? 100 - (rt.diskFree / rt.diskTotal) * 100 : 0} />
                  </div>
                  <dl className="ad-dl">
                    <dt>CPU tiến trình</dt><dd className="num">{rt.processCpu != null ? `${rt.processCpu}%` : "—"}</dd>
                    <dt>Tải hệ thống</dt><dd className="num">{rt.systemLoad != null ? rt.systemLoad.toFixed(2) : "—"}</dd>
                    <dt>Số luồng</dt><dd className="num">{rt.threads}</dd>
                    <dt>Khởi động</dt><dd>{fmtDateTime(rt.startedAt)}</dd>
                  </dl>
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
