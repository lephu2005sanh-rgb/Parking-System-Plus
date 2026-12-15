import { useEffect, useMemo, useState } from "react";
import { Building2, FileUp, Plus, Power, RefreshCw, Search, UserCog } from "lucide-react";
import { adminBuildingApi } from "../../api/admin/catalogApi";
import { userApi } from "../../api/admin/userApi";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { Alert, Avatar, Badge, Bar, Card, Drawer, Empty, Field, PageHead, Select, SkeletonRows } from "../AdminUi";
import { apiError, initials, matches, normRole, unwrap } from "../adminKit";
import { hm } from "../opsKit";
import { CadImportDrawer, View3dLink } from "./AdminCadImport";

const BLANK = { name: "", address: "", phone: "", email: "", openTime: "06:00", closeTime: "22:00", latitude: "", longitude: "", description: "" };

function CreateBuildingDrawer({ onClose, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(BLANK);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.name.trim()) e.name = "Bắt buộc";
    if (!form.address.trim()) e.address = "Bắt buộc";
    if (form.latitude && Number.isNaN(Number(form.latitude))) e.latitude = "Phải là số";
    if (form.longitude && Number.isNaN(Number(form.longitude))) e.longitude = "Phải là số";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await adminBuildingApi.create({
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        description: form.description.trim() || null,
        openTime: form.openTime ? `${form.openTime}:00` : null,
        closeTime: form.closeTime ? `${form.closeTime}:00` : null,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
      });
      toast.success(`Đã tạo bãi ${form.name.trim()}`);
      onCreated();
    } catch (err) {
      toast.error(apiError(err, "Không tạo được bãi xe"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      title="Thêm bãi xe"
      subtitle="Sau khi tạo, gán quản lý để họ dựng tầng, khu, chỗ đỗ, cổng và bảng giá."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="submit" form="ad-create-building" className="ad-btn primary" disabled={saving}>
            {saving ? "Đang tạo…" : "Tạo bãi xe"}
          </button>
        </>
      }
    >
      <form id="ad-create-building" className="ad-form cols" onSubmit={submit} noValidate>
        <Field label="Tên bãi" error={errors.name} className="full">
          <input className="ad-input" id="bd-name" value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Địa chỉ" error={errors.address} className="full">
          <input className="ad-input" id="bd-address" value={form.address} onChange={set("address")} />
        </Field>
        <Field label="Giờ mở cửa"><input className="ad-input" type="time" value={form.openTime} onChange={set("openTime")} /></Field>
        <Field label="Giờ đóng cửa"><input className="ad-input" type="time" value={form.closeTime} onChange={set("closeTime")} /></Field>
        <Field label="Điện thoại"><input className="ad-input" value={form.phone} onChange={set("phone")} /></Field>
        <Field label="Email"><input className="ad-input" type="email" value={form.email} onChange={set("email")} /></Field>
        <Field label="Vĩ độ" error={errors.latitude} hint="Để hiện trên bản đồ"><input className="ad-input num" value={form.latitude} onChange={set("latitude")} placeholder="10.84" /></Field>
        <Field label="Kinh độ" error={errors.longitude}><input className="ad-input num" value={form.longitude} onChange={set("longitude")} placeholder="106.80" /></Field>
        <Field label="Mô tả" className="full">
          <textarea className="ad-textarea" value={form.description} onChange={set("description")} rows={3} />
        </Field>
      </form>
    </Drawer>
  );
}

function AssignManagerDrawer({ building, managers, current, onClose, onSaved }) {
  const toast = useToast();
  const [pick, setPick] = useState(current ? String(current.userId) : "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      if (current && String(current.userId) !== pick) await userApi.assignBuilding(current.userId, null);
      if (pick) await userApi.assignBuilding(Number(pick), building.id);
      toast.success(pick ? "Đã gán quản lý" : "Đã gỡ quản lý khỏi bãi");
      onSaved();
    } catch (err) {
      toast.error(apiError(err, "Không gán được quản lý"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      title="Quản lý phụ trách"
      subtitle={building.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="button" className="ad-btn primary" onClick={save} disabled={saving || pick === (current ? String(current.userId) : "")}>
            {saving ? "Đang lưu…" : "Lưu"}
          </button>
        </>
      }
    >
      <Field label="Chọn quản lý" hint="Quản lý đang phụ trách bãi khác sẽ được chuyển sang bãi này.">
        <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Chọn quản lý">
          <option value="">— Chưa có quản lý —</option>
          {managers.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.fullName || m.username}
              {m.assignedBuildingName && m.assignedBuildingId !== building.id ? ` (đang ở ${m.assignedBuildingName})` : ""}
            </option>
          ))}
        </Select>
      </Field>
      {!managers.length && (
        <Alert tone="info">Chưa có tài khoản quản lý nào. Tạo ở trang Người dùng → "Thêm quản lý".</Alert>
      )}
    </Drawer>
  );
}

export default function AdminBuildings() {
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState([]);
  const [avail, setAvail] = useState({});
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [assignFor, setAssignFor] = useState(null);
  const [cadFor, setCadFor] = useState(null);
  const [imported, setImported] = useState(null); // { name, floorId } – lần nhập bản vẽ gần nhất
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([adminBuildingApi.getAll(), adminBuildingApi.availability().catch(() => ({ data: [] })), userApi.getAll("MANAGER")])
      .then(([b, a, u]) => {
        if (!alive) return;
        setRows(unwrap(b.data, []));
        setAvail(Object.fromEntries(unwrap(a.data, []).map((x) => [x.buildingId, x])));
        setUsers(unwrap(u.data, []).filter((x) => normRole(x.role) === "MANAGER"));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được danh sách bãi")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };

  const managerOf = useMemo(() => {
    const m = {};
    users.forEach((u) => {
      if (u.assignedBuildingId) (m[u.assignedBuildingId] = m[u.assignedBuildingId] || []).push(u);
    });
    return m;
  }, [users]);

  const list = rows
    .filter((b) => matches([b.name, b.address], query))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.id - b.id);
  const activeCount = rows.filter((b) => b.isActive).length;
  const noManager = rows.filter((b) => b.isActive && !managerOf[b.id]?.length).length;

  async function toggle(b) {
    const closing = b.isActive;
    const ok = await confirm({
      title: closing ? `Ngừng hoạt động ${b.name}?` : `Mở lại ${b.name}?`,
      message: closing
        ? "Bãi sẽ ẩn khỏi bản đồ khách, toàn bộ tầng/khu/chỗ đỗ/cổng tạm tắt. Dữ liệu lịch sử được giữ nguyên."
        : "Bãi cùng toàn bộ tầng/khu/chỗ đỗ/cổng bên trong sẽ hoạt động lại. Quản lý bãi kiểm tra lại các chỗ cần bảo trì.",
      confirmLabel: closing ? "Ngừng hoạt động" : "Mở lại",
      tone: closing ? "danger" : "default",
    });
    if (!ok) return;
    setBusyId(b.id);
    try {
      if (closing) await adminBuildingApi.deactivate(b.id);
      else await adminBuildingApi.activate(b.id);
      toast.success(closing ? "Đã ngừng hoạt động bãi" : "Đã mở lại bãi");
      reload();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHead title="Bãi xe" subtitle="Mở bãi mới, nhập mặt bằng từ bản vẽ CAD, ngừng hoặc mở lại, gán quản lý phụ trách. Cổng, giá do quản lý bãi thiết lập.">
        <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} />
        </button>
        <button type="button" className="ad-btn primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> Thêm bãi xe
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}
      {imported && (
        <div style={{ marginBottom: 16 }}>
          <Alert tone="info">
            <span style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              Đã nhập bản vẽ cho {imported.name}. <View3dLink floorId={imported.floorId} />
            </span>
          </Alert>
        </div>
      )}
      {!loading && noManager > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Alert tone="warn">{noManager} bãi đang hoạt động chưa có quản lý phụ trách.</Alert>
        </div>
      )}

      <Card bodyClass={false}>
        <div className="ad-toolbar">
          <div className="ad-search">
            <Search size={16} />
            <input className="ad-input" placeholder="Tìm tên, địa chỉ…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm bãi xe" />
          </div>
          <span className="ad-toolbar-note">{activeCount}/{rows.length} bãi đang hoạt động</span>
        </div>
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Bãi xe</th>
                <th>Trạng thái</th>
                <th>Giờ mở cửa</th>
                <th style={{ width: 200 }}>Sức chứa</th>
                <th>Quản lý</th>
                <th className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <SkeletonRows rows={4} cols={6} />
              ) : list.length ? (
                list.map((b) => {
                  const a = avail[b.id];
                  const mgrs = managerOf[b.id] || [];
                  const used = a ? (a.occupiedSlots || 0) + (a.reservedSlots || 0) : 0;
                  return (
                    <tr key={b.id} className={b.isActive ? "" : "dim"}>
                      <td>
                        <div className="ad-cell-title">{b.name}</div>
                        <div className="ad-cell-sub" title={b.address}>{b.address || "—"}</div>
                      </td>
                      <td>
                        <Badge tone={b.isActive ? "green" : ""} dot>{b.isActive ? "Hoạt động" : "Đã ngừng"}</Badge>
                      </td>
                      <td className="num nowrap">{b.openTime && b.closeTime ? `${hm(b.openTime)} – ${hm(b.closeTime)}` : "24/7"}</td>
                      <td>
                        {a ? (
                          <div className="ad-cap">
                            <span className="num">{used}/{a.totalSlots} chỗ</span>
                            <Bar value={a.totalSlots ? (used / a.totalSlots) * 100 : 0} />
                          </div>
                        ) : (
                          <span className="ad-muted">{b.isActive ? "Chưa có chỗ đỗ" : "—"}</span>
                        )}
                      </td>
                      <td>
                        {mgrs.length ? (
                          <div className="ad-user">
                            <Avatar text={initials(mgrs[0].fullName || mgrs[0].username)} />
                            <div style={{ minWidth: 0 }}>
                              <b>{mgrs[0].fullName || mgrs[0].username}</b>
                              <small>@{mgrs[0].username}{mgrs.length > 1 ? ` · +${mgrs.length - 1}` : ""}</small>
                            </div>
                          </div>
                        ) : (
                          <Badge tone={b.isActive ? "amber" : ""}>Chưa có</Badge>
                        )}
                      </td>
                      <td className="right">
                        <div className="ad-actions">
                          <button type="button" className="ad-btn sm" onClick={() => setCadFor(b)} disabled={!b.isActive}
                            title="Tạo tầng / khu / ô từ bản vẽ CAD (.dxf)">
                            <FileUp size={14} /> Bản vẽ CAD
                          </button>
                          <button type="button" className="ad-btn sm" onClick={() => setAssignFor(b)} disabled={!b.isActive}>
                            <UserCog size={14} /> Gán quản lý
                          </button>
                          <button
                            type="button"
                            className={`ad-btn sm ${b.isActive ? "danger" : ""}`}
                            onClick={() => toggle(b)}
                            disabled={busyId === b.id}
                          >
                            <Power size={14} /> {b.isActive ? "Ngừng" : "Mở lại"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={6}><Empty icon={Building2} title="Không có bãi xe phù hợp" /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {creating && <CreateBuildingDrawer onClose={() => setCreating(false)} onCreated={() => { setCreating(false); reload(); }} />}
      {cadFor && (
        <CadImportDrawer
          building={cadFor}
          onClose={() => setCadFor(null)}
          onDone={(floorId) => { setImported({ name: cadFor.name, floorId }); setCadFor(null); reload(); }}
        />
      )}
      {assignFor && (
        <AssignManagerDrawer
          building={assignFor}
          managers={users}
          current={(managerOf[assignFor.id] || [])[0]}
          onClose={() => setAssignFor(null)}
          onSaved={() => { setAssignFor(null); reload(); }}
        />
      )}
    </>
  );
}
