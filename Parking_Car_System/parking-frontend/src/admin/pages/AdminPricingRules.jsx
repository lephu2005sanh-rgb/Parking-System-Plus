import { useEffect, useMemo, useState } from "react";
import { BadgePercent, FlaskConical, RefreshCw, RotateCcw } from "lucide-react";
import { pricingRuleApi } from "../../api/admin/pricingRuleApi";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { Alert, Badge, Card, Empty, Field, PageHead, Switch } from "../AdminUi";
import { apiError, unwrap, vnd } from "../adminKit";

const GROUPS = [
  { title: "Đặt chỗ & trả trước", keys: ["PREPAY", "CANCEL_REFUND", "NO_SHOW"] },
  { title: "Khi xe vào / ra", keys: ["EARLY_ARRIVAL", "OVERSTAY", "EARLY_EXIT_REFUND", "VIOLATION_FINE"] },
  { title: "Điều chỉnh giá", keys: ["DAILY_CAP", "MIN_CHARGE", "HOLIDAY_SURCHARGE", "OFFPEAK_DISCOUNT", "LONGSTAY_DISCOUNT"] },
];

const PARAM_META = {
  percent: { label: "Tỷ lệ", unit: "%" },
  freeMinutes: { label: "Miễn phí", unit: "phút" },
  blockMinutes: { label: "Mỗi block", unit: "phút" },
  multiplier: { label: "Hệ số", unit: "×", step: 0.1 },
  coolingOffMinutes: { label: "Cân nhắc sau trả", unit: "phút" },
  fullRefundMinutesBefore: { label: "Hoàn 100% nếu trước", unit: "phút" },
  partialRefundMinutesBefore: { label: "Hoàn 1 phần nếu trước", unit: "phút" },
  partialPercent: { label: "Mức hoàn 1 phần", unit: "%" },
  keepPercent: { label: "Giữ lại", unit: "%" },
  amount: { label: "Số tiền", unit: "đ", step: 1000 },
  startHour: { label: "Từ giờ", unit: "h" },
  endHour: { label: "Đến giờ", unit: "h" },
  minHours: { label: "Gửi từ", unit: "giờ" },
  dates: { label: "Ngày lễ (MM-dd hoặc yyyy-MM-dd, cách nhau dấu phẩy)", wide: true },
};

const SOURCE = {
  DEFAULT: { label: "Mặc định", tone: "" },
  GLOBAL: { label: "Bộ chung", tone: "indigo" },
  BUILDING: { label: "Riêng bãi này", tone: "pink" },
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const localInput = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function defaultScenario() {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const at = (h, m = 0) => {
    const d = new Date(start);
    d.setHours(h, m);
    return localInput(d);
  };
  return { hourlyRate: 15000, dailyRate: 100000, start: at(9), end: at(12), entry: at(8, 50), exit: at(12, 40), cancelAt: "" };
}

function ParamInput({ name, value, onChange }) {
  const meta = PARAM_META[name] || { label: name };
  if (Array.isArray(value) || meta.wide) {
    const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
    return (
      <label className="wide">
        {meta.label}
        <input
          className="ad-input"
          defaultValue={text}
          onBlur={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
        />
      </label>
    );
  }
  return (
    <label>
      {meta.label}
      <span className="ad-unit">
        <input
          className="ad-input num"
          type="number"
          step={meta.step || 1}
          min={0}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
        />
        {meta.unit && <i>{meta.unit}</i>}
      </span>
    </label>
  );
}

function RuleCard({ rule, draft, scope, busy, onDraft, onSave, onReset }) {
  const dirty = draft.enabled !== rule.enabled || !same(draft.params, rule.params);
  const src = SOURCE[rule.source] || SOURCE.DEFAULT;
  const overriddenHere = scope ? rule.source === "BUILDING" : rule.source === "GLOBAL";
  const paramKeys = Object.keys(draft.params || {});

  return (
    <div className={`ad-rule ${draft.enabled ? "" : "off"}`}>
      <div className="ad-rule-head">
        <div>
          <b>{rule.label}</b>
          <p>{rule.description}</p>
        </div>
        <Switch
          checked={draft.enabled}
          label={`Bật ${rule.label}`}
          onChange={(v) => onDraft({ ...draft, enabled: v })}
          disabled={busy}
        />
      </div>

      {draft.enabled && paramKeys.length > 0 && (
        <div className="ad-rule-params">
          {paramKeys.map((k) => (
            <ParamInput
              key={Array.isArray(draft.params[k]) ? `${k}:${draft.params[k].join(",")}` : k}
              name={k}
              value={draft.params[k]}
              onChange={(v) => onDraft({ ...draft, params: { ...draft.params, [k]: v } })}
            />
          ))}
        </div>
      )}

      <div className="ad-rule-foot">
        <Badge tone={src.tone}>{src.label}</Badge>
        {dirty && <Badge tone="amber" dot>Chưa lưu</Badge>}
        <span className="grow" />
        {dirty && (
          <button type="button" className="ad-btn sm ghost" onClick={() => onDraft({ enabled: rule.enabled, params: rule.params })} disabled={busy}>
            Bỏ thay đổi
          </button>
        )}
        {overriddenHere && !dirty && (
          <button type="button" className="ad-btn sm ghost" onClick={onReset} disabled={busy} title="Bỏ ghi đè ở cấp này">
            <RotateCcw size={13} /> Đặt lại
          </button>
        )}
        {dirty && (
          <button type="button" className="ad-btn sm primary" onClick={onSave} disabled={busy}>
            {busy ? "Đang lưu…" : "Lưu"}
          </button>
        )}
      </div>
    </div>
  );
}

function Simulator({ scope, drafts }) {
  const [sc, setSc] = useState(defaultScenario);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const set = (k) => (e) => setSc((s) => ({ ...s, [k]: e.target.value }));

  async function run() {
    setRunning(true);
    setError("");
    try {
      const res = await pricingRuleApi.simulate({
        buildingId: scope || null,
        rules: drafts,
        hourlyRate: Number(sc.hourlyRate) || null,
        dailyRate: Number(sc.dailyRate) || null,
        start: sc.start,
        end: sc.end,
        entry: sc.entry || null,
        exit: sc.exit || null,
        cancelAt: sc.cancelAt || null,
      });
      setResult(unwrap(res.data, null));
    } catch (err) {
      setResult(null);
      setError(apiError(err, "Không chạy thử được"));
    } finally {
      setRunning(false);
    }
  }

  const ex = result?.exit;
  return (
    <Card title="Chạy thử" subtitle="Dùng bản nháp đang chỉnh (kể cả chưa lưu). Không ghi gì vào hệ thống.">
      <div className="ad-form cols">
        <Field label="Giá giờ"><input className="ad-input num" type="number" step={1000} value={sc.hourlyRate} onChange={set("hourlyRate")} /></Field>
        <Field label="Giá gói ngày"><input className="ad-input num" type="number" step={1000} value={sc.dailyRate} onChange={set("dailyRate")} /></Field>
        <Field label="Đặt từ"><input className="ad-input" type="datetime-local" value={sc.start} onChange={set("start")} /></Field>
        <Field label="Đặt đến"><input className="ad-input" type="datetime-local" value={sc.end} onChange={set("end")} /></Field>
        <Field label="Xe vào thực tế"><input className="ad-input" type="datetime-local" value={sc.entry} onChange={set("entry")} /></Field>
        <Field label="Xe ra thực tế"><input className="ad-input" type="datetime-local" value={sc.exit} onChange={set("exit")} /></Field>
        <Field label="Thời điểm huỷ (tuỳ chọn)" className="full" hint="Bỏ trống = huỷ 30 phút trước giờ bắt đầu">
          <input className="ad-input" type="datetime-local" value={sc.cancelAt} onChange={set("cancelAt")} />
        </Field>
        <button type="button" className="ad-btn primary full" onClick={run} disabled={running}>
          <FlaskConical size={15} /> {running ? "Đang tính…" : "Tính thử"}
        </button>
      </div>

      {error && <div style={{ marginTop: 14 }}><Alert>{error}</Alert></div>}

      {result && (
        <div className="ad-sim-out" style={{ marginTop: 16 }}>
          <div className="ad-sim-line"><span>Phí khung đã đặt</span><b className="num">{vnd(result.bookedFee)}</b></div>
          {(result.adjustments || []).map((l, i) => (
            <div key={`a${i}`} className="ad-sim-line"><span>↳ {l.label}</span><span className="num">{vnd(l.amount)}</span></div>
          ))}
          <div className="ad-sim-line total">
            <span>{result.mode === "PREPAY" ? "Trả trước khi đặt" : "Tiền cọc khi đặt"}</span>
            <b className="num">{vnd(result.payNow)}</b>
          </div>
          {ex && (
            <>
              {(ex.lines || []).map((l, i) => (
                <div key={`e${i}`} className="ad-sim-line"><span>{l.label}</span><span className="num">{vnd(l.amount)}</span></div>
              ))}
              <div className="ad-sim-line total"><span>Thu thêm khi ra cổng</span><b className="num">{vnd(ex.total)}</b></div>
            </>
          )}
          {result.cancelNow && (
            <div className="ad-sim-line">
              <span>Nếu huỷ: hoàn {result.cancelNow.percent}%</span>
              <span className="num">{vnd(result.cancelNow.amount)}</span>
            </div>
          )}
          {result.noShow && (
            <div className="ad-sim-line">
              <span>Nếu không đến: hoàn {result.noShow.percent}%</span>
              <span className="num">{vnd(result.noShow.amount)}</span>
            </div>
          )}
          {result.summary?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="ad-muted" style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>KHÁCH SẼ THẤY</div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--ad-ink-2)", lineHeight: 1.6 }}>
                {result.summary.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default function AdminPricingRules({ embedded = false, buildingId = null, buildingName = "" }) {
  const toast = useToast();
  const confirm = useConfirm();
  // Admin: bộ chung (không truyền buildingId). Quản lý: ghi đè riêng cho bãi của mình.
  const scope = buildingId ? String(buildingId) : "";
  const [rules, setRules] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    pricingRuleApi.list(scope || null)
      .then((data) => {
        if (!alive) return;
        const list = unwrap(data.data, []);
        setRules(list);
        setDrafts(Object.fromEntries(list.map((r) => [r.key, { enabled: r.enabled, params: r.params || {} }])));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được quy tắc giá")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [scope, tick]);


  const reload = () => {
    setLoading(true);
    setError("");
    setTick((t) => t + 1);
  };

  const byKey = useMemo(() => Object.fromEntries(rules.map((r) => [r.key, r])), [rules]);
  const dirtyCount = rules.filter((r) => {
    const d = drafts[r.key];
    return d && (d.enabled !== r.enabled || !same(d.params, r.params));
  }).length;
  const scopeName = scope ? buildingName || "bãi của bạn" : "bộ chung";

  function replaceRule(view) {
    setRules((list) => list.map((r) => (r.key === view.key ? view : r)));
    setDrafts((d) => ({ ...d, [view.key]: { enabled: view.enabled, params: view.params || {} } }));
  }

  async function save(key) {
    setBusyKey(key);
    try {
      const res = await pricingRuleApi.update(key, drafts[key], scope || null);
      replaceRule(unwrap(res.data, byKey[key]));
      toast.success(`Đã lưu "${byKey[key].label}" cho ${scopeName}`);
    } catch (err) {
      toast.error(apiError(err, "Không lưu được quy tắc"));
    } finally {
      setBusyKey("");
    }
  }

  async function reset(key) {
    const ok = await confirm({
      title: "Đặt lại quy tắc?",
      message: scope
        ? `"${byKey[key].label}" ở ${scopeName} sẽ quay về theo bộ chung.`
        : `"${byKey[key].label}" sẽ quay về giá trị mặc định của hệ thống.`,
      confirmLabel: "Đặt lại",
      tone: "warning",
    });
    if (!ok) return;
    setBusyKey(key);
    try {
      const res = await pricingRuleApi.reset(key, scope || null);
      replaceRule(unwrap(res.data, byKey[key]));
      toast.success("Đã đặt lại");
    } catch (err) {
      toast.error(apiError(err, "Không đặt lại được"));
    } finally {
      setBusyKey("");
    }
  }

  return (
    <>
      {embedded ? (
        <div className="ad-subhead">
          <p>Trả trước, hoàn huỷ, quá giờ, giảm giá… áp dụng cho mọi bãi khi đặt chỗ và tính phí.</p>
          <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại quy tắc giá" disabled={loading}>
            <RefreshCw size={16} />
          </button>
        </div>
      ) : (
        <PageHead title="Quy tắc giá" subtitle="Trả trước, hoàn huỷ, quá giờ, giảm giá… áp dụng khi đặt chỗ và tính phí">
          <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading}>
            <RefreshCw size={16} />
          </button>
        </PageHead>
      )}

      <div className="ad-stack" style={{ gap: 12, marginBottom: 16 }}>
        <Alert tone="info">
          Hiện chỉ áp dụng cho <b>ô tô</b> (CAR, ELECTRIC_CAR); xe máy vẫn tính theo cách cũ.{" "}
          {scope ? (
            <>
              <b>{scopeName}</b> đang dùng bộ chung do quản trị đặt. Bật/sửa một quy tắc ở đây sẽ ghi đè riêng cho bãi
              này; bấm <b>Đặt lại</b> để quay về bộ chung.
            </>
          ) : (
            <>Đây là <b>bộ chung</b> cho mọi bãi; quản lý từng bãi có thể ghi đè riêng cho bãi của mình.</>
          )}
          {" "}Booking đã tạo giữ nguyên quy tắc tại thời điểm đặt.
        </Alert>
        {dirtyCount > 0 && <Alert tone="warn">Có {dirtyCount} quy tắc chưa lưu.</Alert>}
        {error && <Alert>{error}</Alert>}
      </div>

      <div className="ad-grid two" style={{ alignItems: "start" }}>
        <div className="ad-stack">
          {loading && !rules.length ? (
            <Card><div className="ad-skel" style={{ height: 220 }} /></Card>
          ) : rules.length ? (
            GROUPS.map((g) => (
              <Card key={g.title} title={g.title} bodyClass={false}>
                <div style={{ marginTop: 8 }}>
                  {g.keys.filter((k) => byKey[k] && drafts[k]).map((k) => (
                    <RuleCard
                      key={k}
                      rule={byKey[k]}
                      draft={drafts[k]}
                      scope={scope}
                      busy={busyKey === k}
                      onDraft={(d) => setDrafts((all) => ({ ...all, [k]: d }))}
                      onSave={() => save(k)}
                      onReset={() => reset(k)}
                    />
                  ))}
                </div>
              </Card>
            ))
          ) : (
            <Card><Empty icon={BadgePercent} title="Chưa có quy tắc nào" /></Card>
          )}
        </div>
        <div style={{ position: "sticky", top: 84 }}>
          <Simulator scope={scope} drafts={drafts} />
        </div>
      </div>
    </>
  );
}
