// Danh mục dùng chung cho mọi bãi: loại xe và mẫu ca làm việc. Chỉ admin sửa; quản lý bãi
// dùng các danh mục này (tạo khu theo loại xe, phân nhân viên vào ca).
import { useEffect, useState } from "react";
import { CarFront, Clock, Pencil, Plus, Power, RefreshCw } from "lucide-react";
import { vehicleTypeApi } from "../../api/manager/vehicleTypeApi";
import { shiftTemplateApi } from "../../api/admin/catalogApi";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { Alert, Badge, Card, Drawer, Empty, Field, Select, SkeletonRows } from "../AdminUi";
import { apiError, unwrap, vnd } from "../adminKit";
import { hm } from "../opsKit";

const SIZE_LABEL = { SMALL: "Nhỏ (xe máy)", MEDIUM: "Vừa", LARGE: "Lớn (ô tô)" };

function useList(load) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    load()
      .then((r) => {
        if (!alive) return;
        setRows(unwrap(r.data, []));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được dữ liệu")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [load, tick]);
  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };
  return { rows, loading, error, reload };
}

function SubHead({ text, onReload, onAdd, addLabel, loading }) {
  return (
    <div className="ad-subhead">
      <p>{text}</p>
      <div className="ad-head-actions">
        <button type="button" className="ad-btn icon" onClick={onReload} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} />
        </button>
        <button type="button" className="ad-btn primary" onClick={onAdd}>
          <Plus size={16} /> {addLabel}
        </button>
      </div>
    </div>
  );
}

// ── Loại xe ──────────────────────────────────────────────────────────────────

const VT_BLANK = { name: "", description: "", slotSize: "LARGE", hourlyRate: "", dailyRate: "" };

function VehicleTypeDrawer({ item, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(
    item
      ? { name: item.name, description: item.description || "", slotSize: item.slotSize, hourlyRate: String(item.hourlyRate ?? ""), dailyRate: item.dailyRate != null ? String(item.dailyRate) : "" }
      : VT_BLANK
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.name.trim()) e.name = "Bắt buộc";
    if (form.hourlyRate === "" || Number(form.hourlyRate) < 0) e.hourlyRate = "Nhập giá ≥ 0";
    if (form.dailyRate !== "" && Number(form.dailyRate) < 0) e.dailyRate = "Nhập giá ≥ 0";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body = {
      name: form.name.trim().toUpperCase(),
      description: form.description.trim() || null,
      slotSize: form.slotSize,
      hourlyRate: Number(form.hourlyRate),
      dailyRate: form.dailyRate === "" ? null : Number(form.dailyRate),
    };
    try {
      if (item) await vehicleTypeApi.update(item.id, body);
      else await vehicleTypeApi.create(body);
      toast.success(item ? "Đã cập nhật loại xe" : "Đã thêm loại xe");
      onSaved();
    } catch (err) {
      toast.error(apiError(err, "Không lưu được loại xe"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      title={item ? `Sửa loại xe ${item.name}` : "Thêm loại xe"}
      subtitle="Áp dụng cho mọi bãi. Giá ở đây là giá tham chiếu; bảng giá thực tế do từng bãi đặt."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="submit" form="ad-vt-form" className="ad-btn primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}</button>
        </>
      }
    >
      <form id="ad-vt-form" className="ad-form cols" onSubmit={submit} noValidate>
        <Field label="Mã loại xe" error={errors.name} hint="VD: CAR, ELECTRIC_CAR">
          <input className="ad-input" value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Cỡ chỗ đỗ">
          <Select value={form.slotSize} onChange={set("slotSize")}>
            {Object.entries(SIZE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Tên hiển thị" className="full">
          <input className="ad-input" value={form.description} onChange={set("description")} placeholder="Ô tô điện" />
        </Field>
        <Field label="Giá giờ tham chiếu" error={errors.hourlyRate}>
          <span className="ad-unit"><input className="ad-input num" type="number" min={0} step={1000} value={form.hourlyRate} onChange={set("hourlyRate")} /><i>đ</i></span>
        </Field>
        <Field label="Giá ngày tham chiếu" error={errors.dailyRate} hint="Bỏ trống nếu không có gói ngày">
          <span className="ad-unit"><input className="ad-input num" type="number" min={0} step={1000} value={form.dailyRate} onChange={set("dailyRate")} /><i>đ</i></span>
        </Field>
      </form>
    </Drawer>
  );
}

const loadVehicleTypes = () => vehicleTypeApi.getAll();

export function VehicleTypesTab() {
  const toast = useToast();
  const confirm = useConfirm();
  const { rows, loading, error, reload } = useList(loadVehicleTypes);
  const [editing, setEditing] = useState(undefined);

  async function deactivate(v) {
    const ok = await confirm({
      title: `Ngừng dùng loại xe ${v.name}?`,
      message: "Các khu đỗ dành cho loại xe này ở mọi bãi sẽ không nhận xe mới. Lịch sử vẫn được giữ.",
      confirmLabel: "Ngừng dùng",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await vehicleTypeApi.delete(v.id);
      toast.success("Đã ngừng dùng loại xe");
      reload();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  return (
    <>
      <SubHead text="Loại xe hệ thống nhận gửi. Quản lý bãi chọn loại xe khi tạo khu đỗ." onReload={reload} onAdd={() => setEditing(null)} addLabel="Thêm loại xe" loading={loading} />
      {error && <div style={{ marginBottom: 12 }}><Alert>{error}</Alert></div>}
      <Card bodyClass={false}>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Loại xe</th>
                <th>Cỡ chỗ đỗ</th>
                <th className="right">Giá giờ</th>
                <th className="right">Giá ngày</th>
                <th>Trạng thái</th>
                <th className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <SkeletonRows rows={2} cols={6} />
              ) : rows.length ? (
                rows.map((v) => (
                  <tr key={v.id} className={v.isActive === false ? "dim" : ""}>
                    <td>
                      <div className="ad-cell-title">{v.description || v.name}</div>
                      <div className="ad-cell-sub ad-mono">{v.name}</div>
                    </td>
                    <td className="nowrap">{SIZE_LABEL[v.slotSize] || v.slotSize}</td>
                    <td className="right num nowrap">{vnd(v.hourlyRate)}</td>
                    <td className="right num nowrap">{v.dailyRate != null ? vnd(v.dailyRate) : <span className="ad-muted">—</span>}</td>
                    <td><Badge tone={v.isActive === false ? "" : "green"} dot>{v.isActive === false ? "Ngừng dùng" : "Đang dùng"}</Badge></td>
                    <td className="right">
                      <div className="ad-actions">
                        <button type="button" className="ad-btn sm" onClick={() => setEditing(v)}><Pencil size={14} /> Sửa</button>
                        {v.isActive !== false && (
                          <button type="button" className="ad-btn sm danger" onClick={() => deactivate(v)}><Power size={14} /> Ngừng</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={6}><Empty icon={CarFront} title="Chưa có loại xe" /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {editing !== undefined && (
        <VehicleTypeDrawer item={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />
      )}
    </>
  );
}

// ── Ca làm việc mẫu ─────────────────────────────────────────────────────────

function ShiftDrawer({ item, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(
    item ? { shiftName: item.shiftName, startTime: hm(item.startTime), endTime: hm(item.endTime) } : { shiftName: "", startTime: "06:00", endTime: "14:00" }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const overnight = form.startTime && form.endTime && form.endTime < form.startTime;

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.shiftName.trim()) e.shiftName = "Bắt buộc";
    if (!form.startTime) e.startTime = "Bắt buộc";
    if (!form.endTime) e.endTime = "Bắt buộc";
    if (form.startTime && form.startTime === form.endTime) e.endTime = "Giờ kết thúc phải khác giờ bắt đầu";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body = { shiftName: form.shiftName.trim(), startTime: `${form.startTime}:00`, endTime: `${form.endTime}:00`, status: item?.status || "ACTIVE" };
    try {
      if (item) await shiftTemplateApi.update(item.shiftId, body);
      else await shiftTemplateApi.create(body);
      toast.success(item ? "Đã cập nhật ca" : "Đã thêm ca");
      onSaved();
    } catch (err) {
      toast.error(apiError(err, "Không lưu được ca"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      title={item ? `Sửa ${item.shiftName}` : "Thêm ca làm việc"}
      subtitle="Khung giờ ca dùng chung. Quản lý bãi phân nhân viên vào các ca này."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="submit" form="ad-shift-form" className="ad-btn primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu"}</button>
        </>
      }
    >
      <form id="ad-shift-form" className="ad-form cols" onSubmit={submit} noValidate>
        <Field label="Tên ca" error={errors.shiftName} className="full">
          <input className="ad-input" value={form.shiftName} onChange={set("shiftName")} placeholder="Ca sáng" />
        </Field>
        <Field label="Bắt đầu" error={errors.startTime}><input className="ad-input" type="time" value={form.startTime} onChange={set("startTime")} /></Field>
        <Field label="Kết thúc" error={errors.endTime}><input className="ad-input" type="time" value={form.endTime} onChange={set("endTime")} /></Field>
        {overnight && <div className="full"><Alert tone="info">Ca qua đêm: kết thúc vào sáng hôm sau.</Alert></div>}
      </form>
    </Drawer>
  );
}

const loadShifts = () => shiftTemplateApi.getAll();

export function ShiftTemplatesTab() {
  const toast = useToast();
  const confirm = useConfirm();
  const { rows, loading, error, reload } = useList(loadShifts);
  const [editing, setEditing] = useState(undefined);

  async function deactivate(s) {
    const ok = await confirm({
      title: `Ngừng dùng ${s.shiftName}?`,
      message: "Quản lý bãi sẽ không phân được nhân viên vào ca này nữa. Lịch đã phân vẫn giữ.",
      confirmLabel: "Ngừng dùng",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await shiftTemplateApi.deactivate(s.shiftId);
      toast.success("Đã ngừng dùng ca");
      reload();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  const sorted = [...rows].sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
  return (
    <>
      <SubHead text="Khung giờ ca chuẩn cho mọi bãi. Quản lý bãi phân nhân viên vào ca và chấm công." onReload={reload} onAdd={() => setEditing(null)} addLabel="Thêm ca" loading={loading} />
      {error && <div style={{ marginBottom: 12 }}><Alert>{error}</Alert></div>}
      <Card bodyClass={false}>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Ca</th>
                <th>Khung giờ</th>
                <th>Thời lượng</th>
                <th>Trạng thái</th>
                <th className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <SkeletonRows rows={3} cols={5} />
              ) : sorted.length ? (
                sorted.map((s) => {
                  const [sh, sm] = hm(s.startTime).split(":").map(Number);
                  const [eh, em] = hm(s.endTime).split(":").map(Number);
                  let mins = eh * 60 + em - (sh * 60 + sm);
                  if (mins <= 0) mins += 1440;
                  const active = String(s.status || "ACTIVE").toUpperCase() === "ACTIVE";
                  return (
                    <tr key={s.shiftId} className={active ? "" : "dim"}>
                      <td><div className="ad-cell-title">{s.shiftName}</div></td>
                      <td className="num nowrap">
                        {hm(s.startTime)} – {hm(s.endTime)}
                        {eh * 60 + em <= sh * 60 + sm && <Badge tone="violet">Qua đêm</Badge>}
                      </td>
                      <td className="num nowrap">{Math.floor(mins / 60)} giờ{mins % 60 ? ` ${mins % 60} phút` : ""}</td>
                      <td><Badge tone={active ? "green" : ""} dot>{active ? "Đang dùng" : "Ngừng dùng"}</Badge></td>
                      <td className="right">
                        <div className="ad-actions">
                          <button type="button" className="ad-btn sm" onClick={() => setEditing(s)}><Pencil size={14} /> Sửa</button>
                          {active && <button type="button" className="ad-btn sm danger" onClick={() => deactivate(s)}><Power size={14} /> Ngừng</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={5}><Empty icon={Clock} title="Chưa có ca làm việc" /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      {editing !== undefined && (
        <ShiftDrawer item={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />
      )}
    </>
  );
}
