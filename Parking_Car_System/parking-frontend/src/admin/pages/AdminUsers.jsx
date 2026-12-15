import { useEffect, useMemo, useState } from "react";
import { Lock, RefreshCw, Search, Unlock, UserPlus, Users } from "lucide-react";
import { userApi } from "../../api/admin/userApi";
import { buildingApi } from "../../api/manager/buildingApi";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { getUsername } from "../../utils/auth";
import { Alert, Avatar, Badge, Card, Chips, Drawer, Empty, Field, PageHead, SkeletonRows } from "../AdminUi";
import StaffPermissionsEditor from "../../ui/components/StaffPermissionsEditor";
import { apiError, initials, matches, normRole, roleMeta, ROLE_META, statusMeta, unwrap } from "../adminKit";
import Dropdown from "../../ui/components/Dropdown";

const PAGE = 12;
const BLANK = { username: "", fullName: "", email: "", phone: "", password: "", buildingId: "" };
const needsBuilding = (role) => ["STAFF", "MANAGER"].includes(normRole(role));

function UserDrawer({ user, buildings, me, onClose, onSaved }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [role, setRole] = useState(normRole(user.role));
  const [building, setBuilding] = useState(user.assignedBuildingId ? String(user.assignedBuildingId) : "");
  const [busy, setBusy] = useState("");
  const isMe = user.username === me;
  const locked = String(user.status).toUpperCase() === "LOCKED";
  const st = statusMeta(user.status);
  const rm = roleMeta(user.role);

  async function run(kind, fn, okMsg) {
    setBusy(kind);
    try {
      await fn();
      toast.success(okMsg);
      onSaved();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy("");
    }
  }

  async function saveRole() {
    const ok = await confirm({
      title: "Đổi vai trò?",
      message: `${user.username}: ${rm.label} → ${roleMeta(role).label}. Quyền truy cập thay đổi ở lần đăng nhập tiếp theo.`,
      confirmLabel: "Đổi vai trò",
      tone: role === "ADMIN" ? "warning" : "default",
    });
    if (ok) run("role", () => userApi.changeRole(user.userId, role), "Đã đổi vai trò");
  }

  async function toggleLock() {
    const next = locked ? "ACTIVE" : "LOCKED";
    const ok = await confirm({
      title: locked ? "Mở khoá tài khoản?" : "Khoá tài khoản?",
      message: locked
        ? `${user.username} sẽ đăng nhập lại được.`
        : `${user.username} sẽ không thể đăng nhập cho tới khi được mở khoá.`,
      confirmLabel: locked ? "Mở khoá" : "Khoá",
      tone: locked ? "default" : "danger",
    });
    if (ok) run("status", () => userApi.changeStatus(user.userId, next), locked ? "Đã mở khoá" : "Đã khoá tài khoản");
  }

  function saveBuilding() {
    run(
      "building",
      () => userApi.assignBuilding(user.userId, building || null),
      building ? "Đã gán bãi xe" : "Đã gỡ khỏi bãi xe"
    );
  }

  return (
    <Drawer open title={user.fullName || user.username} subtitle={`@${user.username}`} onClose={onClose}>
      <div className="ad-user">
        <Avatar text={initials(user.fullName || user.username)} />
        <div style={{ display: "flex", gap: 6 }}>
          <Badge tone={rm.tone}>{rm.label}</Badge>
          <Badge tone={st.tone} dot>{st.label}</Badge>
          {isMe && <Badge>Bạn</Badge>}
        </div>
      </div>

      <section className="ad-section">
        <h4>Thông tin</h4>
        <dl className="ad-dl">
          <dt>Mã</dt><dd className="ad-mono">#{user.userId}</dd>
          <dt>Email</dt><dd>{user.email || "—"}</dd>
          <dt>Điện thoại</dt><dd>{user.phone || "—"}</dd>
          <dt>Bãi xe</dt><dd>{user.assignedBuildingName || "—"}</dd>
        </dl>
      </section>

      <section className="ad-section">
        <h4>Vai trò</h4>
        <div style={{ display: "flex", gap: 8 }}>
          <Dropdown style={{ flex: 1 }} value={role} onChange={(e) => setRole(e.target.value)} disabled={isMe} aria-label="Vai trò">
            {Object.entries(ROLE_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Dropdown>
          <button type="button" className="ad-btn primary" onClick={saveRole} disabled={isMe || role === normRole(user.role) || !!busy}>
            {busy === "role" ? "Đang lưu…" : "Lưu"}
          </button>
        </div>
        {isMe && <small className="ad-muted">Không thể tự đổi vai trò của chính mình.</small>}
      </section>

      {needsBuilding(user.role) && (
        <section className="ad-section">
          <h4>Bãi xe phụ trách</h4>
          <div style={{ display: "flex", gap: 8 }}>
            <Dropdown style={{ flex: 1 }} value={building} onChange={(e) => setBuilding(e.target.value)} aria-label="Bãi xe">
              <option value="">— Chưa gán —</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Dropdown>
            <button
              type="button"
              className="ad-btn primary"
              onClick={saveBuilding}
              disabled={building === (user.assignedBuildingId ? String(user.assignedBuildingId) : "") || !!busy}
            >
              {busy === "building" ? "Đang lưu…" : "Lưu"}
            </button>
          </div>
        </section>
      )}

      {normRole(user.role) === "STAFF" && (
        <section className="ad-section">
          <h4>Quyền nhân viên</h4>
          <StaffPermissionsEditor userId={user.userId} />
        </section>
      )}

      <section className="ad-section">
        <h4>Truy cập</h4>
        <button type="button" className={`ad-btn ${locked ? "" : "danger"}`} onClick={toggleLock} disabled={isMe || !!busy}>
          {locked ? <Unlock size={15} /> : <Lock size={15} />}
          {busy === "status" ? "Đang xử lý…" : locked ? "Mở khoá tài khoản" : "Khoá tài khoản"}
        </button>
      </section>
    </Drawer>
  );
}

function CreateStaffDrawer({ buildings, onClose, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(BLANK);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function validate() {
    const e = {};
    if (form.username.trim().length < 3) e.username = "Tối thiểu 3 ký tự";
    if (!form.fullName.trim()) e.fullName = "Bắt buộc";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Email không hợp lệ";
    if (form.password.length < 6) e.password = "Tối thiểu 6 ký tự";
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      await userApi.createStaff({
        username: form.username.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        buildingId: form.buildingId ? Number(form.buildingId) : null,
        roleName: "MANAGER",
      });
      toast.success(`Đã tạo quản lý ${form.username.trim()}`);
      onCreated();
    } catch (err) {
      toast.error(apiError(err, "Không tạo được tài khoản"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      title="Thêm quản lý bãi"
      subtitle="Tài khoản quản lý được kích hoạt ngay. Nhân viên của từng bãi do quản lý bãi đó tự tạo."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="submit" form="ad-create-staff" className="ad-btn primary" disabled={saving}>
            {saving ? "Đang tạo…" : "Tạo tài khoản"}
          </button>
        </>
      }
    >
      <form id="ad-create-staff" className="ad-form" onSubmit={submit} noValidate>
        <Field label="Tên đăng nhập" error={errors.username}>
          <input className="ad-input" id="cs-username" value={form.username} onChange={set("username")} autoComplete="off" />
        </Field>
        <Field label="Họ tên" error={errors.fullName}>
          <input className="ad-input" id="cs-fullname" value={form.fullName} onChange={set("fullName")} />
        </Field>
        <Field label="Email" error={errors.email}>
          <input className="ad-input" id="cs-email" type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Điện thoại" hint="Không bắt buộc">
          <input className="ad-input" id="cs-phone" value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Mật khẩu tạm" error={errors.password} hint="Gửi cho quản lý, họ có thể đổi sau.">
          <input className="ad-input" id="cs-password" type="text" value={form.password} onChange={set("password")} autoComplete="new-password" />
        </Field>
        <Field label="Bãi xe phụ trách" hint="Có thể gán sau ở trang Bãi xe.">
          <Dropdown style={{ width: "100%" }} value={form.buildingId} onChange={set("buildingId")}>
            <option value="">— Chưa gán —</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Dropdown>
        </Field>
      </form>
    </Drawer>
  );
}

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const me = getUsername();

  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([userApi.getAll(), buildingApi.getAll().catch(() => ({ data: [] }))])
      .then((data) => {
        if (!alive) return;
        setUsers(unwrap(data[0].data, []));
        setBuildings(unwrap(data[1].data, []));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không tải được danh sách người dùng")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };


  const counts = useMemo(() => {
    const c = { ALL: users.length };
    users.forEach((u) => {
      const r = normRole(u.role);
      c[r] = (c[r] || 0) + 1;
    });
    return c;
  }, [users]);

  const filtered = useMemo(
    () =>
      users
        .filter((u) => role === "ALL" || normRole(u.role) === role)
        .filter((u) => status === "ALL" || String(u.status).toUpperCase() === status)
        .filter((u) => matches([u.username, u.fullName, u.email, u.phone, u.assignedBuildingName], query))
        .sort((a, b) => (a.userId || 0) - (b.userId || 0)),
    [users, role, status, query]
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE, current * PAGE);
  const selected = users.find((u) => u.userId === selectedId);

  const roleOptions = [
    { value: "ALL", label: "Tất cả", count: counts.ALL },
    ...Object.entries(ROLE_META).map(([k, v]) => ({ value: k, label: v.label, count: counts[k] || 0 })),
  ];

  return (
    <>
      <PageHead title="Người dùng" subtitle="Tài khoản khách hàng và nội bộ, phân quyền, khoá/mở khoá">
        <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} />
        </button>
        <button type="button" className="ad-btn primary" onClick={() => setCreating(true)}>
          <UserPlus size={16} /> Thêm quản lý
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      <Card bodyClass={false}>
        <div className="ad-toolbar">
          <div className="ad-search">
            <Search size={16} />
            <input
              className="ad-input"
              placeholder="Tìm tên, email, SĐT, bãi xe…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              aria-label="Tìm người dùng"
            />
          </div>
          <Chips options={roleOptions} value={role} onChange={(v) => { setRole(v); setPage(1); }} label="Lọc theo vai trò" />
          <Dropdown value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Lọc trạng thái" style={{ marginLeft: "auto" }}>
            <option value="ALL">Mọi trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="PENDING">Chờ xác thực</option>
            <option value="LOCKED">Đã khoá</option>
            <option value="INACTIVE">Ngừng</option>
          </Dropdown>
        </div>

        <div className="ad-table-wrap">
          <table className="ad-table ad-collapse">
            <thead>
              <tr>
                <th>Người dùng</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Điện thoại</th>
                <th>Bãi xe</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonRows rows={6} cols={5} />
              ) : rows.length ? (
                rows.map((u) => {
                  const rm = roleMeta(u.role);
                  const st = statusMeta(u.status);
                  return (
                    <tr
                      key={u.userId}
                      className="clickable"
                      tabIndex={0}
                      onClick={() => setSelectedId(u.userId)}
                      onKeyDown={(e) => e.key === "Enter" && setSelectedId(u.userId)}
                    >
                      <td>
                        <div className="ad-user">
                          <Avatar text={initials(u.fullName || u.username)} />
                          <div style={{ minWidth: 0 }}>
                            <b>{u.fullName || u.username}{u.username === me && <span className="ad-muted" style={{ fontWeight: 400 }}> (bạn)</span>}</b>
                            <small>@{u.username} · {u.email || "chưa có email"}</small>
                            <span className="m-only">
                              <Badge tone={rm.tone}>{rm.label}</Badge>
                              <Badge tone={st.tone} dot>{st.label}</Badge>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td><Badge tone={rm.tone}>{rm.label}</Badge></td>
                      <td><Badge tone={st.tone} dot>{st.label}</Badge></td>
                      <td className="ad-muted num">{u.phone || "—"}</td>
                      <td className={u.assignedBuildingName ? "" : "ad-muted"}>{u.assignedBuildingName || "—"}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <Empty icon={Users} title="Không có người dùng phù hợp">Thử bỏ bớt bộ lọc hoặc từ khoá.</Empty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="ad-table-foot">
          <span>
            {filtered.length ? `${(current - 1) * PAGE + 1}–${Math.min(current * PAGE, filtered.length)} / ${filtered.length}` : "0"} người dùng
          </span>
          <div className="ad-pager">
            <button type="button" className="ad-btn sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>Trước</button>
            <span className="num">{current}/{pages}</span>
            <button type="button" className="ad-btn sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Sau</button>
          </div>
        </div>
      </Card>

      {selected && (
        <UserDrawer
          key={`${selected.userId}-${selected.role}-${selected.status}-${selected.assignedBuildingId}`}
          user={selected}
          buildings={buildings}
          me={me}
          onClose={() => setSelectedId(null)}
          onSaved={reload}
        />
      )}
      {creating && (
        <CreateStaffDrawer
          buildings={buildings}
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); reload(); }}
        />
      )}
    </>
  );
}
