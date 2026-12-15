// Bọc trang nhân viên cần một quyền phụ: thiếu quyền thì hiện thông báo thay vì trang thao tác.
// Backend vẫn chặn thật (403); đây chỉ để nhân viên biết vì sao và liên hệ ai.
import { Lock } from "lucide-react";
import { STAFF_PERMISSIONS, useStaffPermissions } from "../../utils/staffPermissions";

export default function RequireStaffPermission({ perm, children }) {
  const { can } = useStaffPermissions();
  if (can(perm)) return children;
  const meta = STAFF_PERMISSIONS.find((p) => p.key === perm);
  return (
    <section className="ad-card">
      <div className="ad-locked">
        <Lock size={34} />
        <b>Bạn chưa được cấp quyền “{meta?.label || perm}”</b>
        <span>{meta?.desc}</span>
        <span>Liên hệ quản lý bãi để được bật quyền này.</span>
      </div>
    </section>
  );
}
