import { useSearchParams } from "react-router-dom";
import { PageHead, Segmented } from "../AdminUi";
import AdminSystemConfig from "./AdminSystemConfig";
import AdminPricingRules from "./AdminPricingRules";
import { ShiftTemplatesTab, VehicleTypesTab } from "./AdminCatalogs";

const TABS = [
  { value: "operation", label: "Đặt chỗ & tính phí" },
  { value: "pricing", label: "Quy tắc giá" },
  { value: "vehicle-types", label: "Loại xe" },
  { value: "shifts", label: "Ca làm việc" },
];

// Thông số dùng chung cho tất cả các bãi. Thiết lập riêng từng bãi (bảng giá, ghi đè quy tắc,
// cấu trúc tầng/khu/chỗ, cổng, ca trực) thuộc cổng quản lý bãi.
export default function AdminGlobalSettings() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "operation";

  return (
    <>
      <PageHead title="Thông số chung" subtitle="Áp dụng cho tất cả các bãi xe trong hệ thống">
        <Segmented options={TABS} value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} label="Nhóm thông số" />
      </PageHead>
      {tab === "pricing" ? (
        <AdminPricingRules embedded />
      ) : tab === "vehicle-types" ? (
        <VehicleTypesTab />
      ) : tab === "shifts" ? (
        <ShiftTemplatesTab />
      ) : (
        <AdminSystemConfig embedded />
      )}
    </>
  );
}
