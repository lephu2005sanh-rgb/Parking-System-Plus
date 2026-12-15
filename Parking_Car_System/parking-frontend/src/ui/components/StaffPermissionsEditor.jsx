// Bật / tắt quyền phụ của một nhân viên — dùng chung cho cổng quản lý bãi và cổng quản trị.
import { useEffect, useState } from "react";
import { Alert, Switch } from "../../admin/AdminUi";
import { apiError } from "../../admin/adminKit";
import { staffPermissionApi } from "../../api/staffPermissionApi";
import { STAFF_PERMISSIONS } from "../../utils/staffPermissions";
import { unwrapApiData } from "../../utils/api";
import { useToast } from "./Toast";

export default function StaffPermissionsEditor({ userId }) {
  const toast = useToast();
  const [perms, setPerms] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    staffPermissionApi
      .get(userId)
      .then((r) => alive && (setPerms(unwrapApiData(r.data, {})), setError("")))
      .catch((err) => alive && setError(apiError(err, "Không tải được quyền của nhân viên.")));
    return () => {
      alive = false;
    };
  }, [userId]);

  async function toggle(key, value) {
    setBusy(key);
    setPerms((p) => ({ ...p, [key]: value }));
    try {
      const r = await staffPermissionApi.update(userId, { [key]: value });
      setPerms(unwrapApiData(r.data, {}));
      const meta = STAFF_PERMISSIONS.find((p) => p.key === key);
      toast.success(`${value ? "Đã bật" : "Đã tắt"} quyền “${meta?.label || key}”`);
    } catch (err) {
      setPerms((p) => ({ ...p, [key]: !value }));
      toast.error(apiError(err, "Không lưu được quyền."));
    } finally {
      setBusy("");
    }
  }

  if (error) return <Alert>{error}</Alert>;

  return (
    <div className="ad-perms">
      {STAFF_PERMISSIONS.map((p) => (
        <div key={p.key} className={`ad-perm ${perms && perms[p.key] === false ? "off" : ""}`}>
          <div>
            <b>{p.label}</b>
            <p>{p.desc}</p>
          </div>
          {perms ? (
            <Switch
              checked={perms[p.key] !== false}
              onChange={(v) => toggle(p.key, v)}
              disabled={!!busy}
              label={p.label}
            />
          ) : (
            <div className="ad-skel" style={{ width: 38, height: 22, borderRadius: 999 }} />
          )}
        </div>
      ))}
      <small className="ad-muted">Có hiệu lực ngay ở lần thao tác kế tiếp của nhân viên, không cần đăng nhập lại.</small>
    </div>
  );
}
