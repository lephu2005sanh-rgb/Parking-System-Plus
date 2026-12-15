import AdminPricingRules from "../../admin/pages/AdminPricingRules";
import { getAssignedBuildingId, getAssignedBuildingName } from "../../utils/auth";
import "../../assets/css/admin.css";

// Quản lý bãi ghi đè quy tắc giá cho riêng bãi của mình (bộ chung do admin đặt).
export default function ManagerPricingRulesPage() {
  const buildingId = getAssignedBuildingId();
  if (!buildingId) {
    return (
      <div className="ad-scope">
        <div className="ad-alert warn">Tài khoản chưa được gán bãi xe nên chưa thể chỉnh quy tắc giá. Liên hệ quản trị viên.</div>
      </div>
    );
  }
  return (
    <div className="ad-scope">
      <AdminPricingRules buildingId={buildingId} buildingName={getAssignedBuildingName()} />
    </div>
  );
}
