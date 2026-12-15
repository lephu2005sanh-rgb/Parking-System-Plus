import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
// Ban do 3D (FRS-30) tai rieng: three.js chi tai khi mo trang nay, khong lam nang trang khac.
const Map3DPage = lazy(() => import("../map3d/Map3DPage"));
const LotPreviewPage = lazy(() => import("../map3d/generator/LotPreviewPage"));
const AccountPage = lazy(() => import("../account/AccountPage"));
import PublicLayout from "../layouts/PublicLayout";
import PublicSlotListPage from "../pages/public/PublicSlotListPage";
import CustomerLoginPage from "../pages/auth/CustomerLoginPage";
import RegisterPage from "../pages/auth/RegisterPage";
import VerifyEmailPage from "../pages/auth/VerifyEmailPage";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";
import UnauthorizedPage from "../pages/auth/UnauthorizedPage";
import StaffLoginPage from "../pages/auth/StaffLoginPage";
import RolePortalLayout from "../ui/components/RolePortalLayout";
import RequireStaffPermission from "../ui/components/RequireStaffPermission";
import StaffDashboard from "../pages/staff/StaffDashboard";
import StaffNotificationPage from "../pages/staff/StaffNotificationPage";
import UnifiedQrScanPage from "../pages/staff/UnifiedQrScanPage";
import StaffGatePage from "../pages/staff/GatePage";
import ParkingSessionPage from "../pages/staff/ParkingSessionPage";
import PaymentProcessingPage from "../pages/staff/PaymentProcessingPage";
import ExceptionCasePage from "../pages/staff/ExceptionCasePage";
import ManagerDashboard from "../pages/manager/ManagerDashboard";
import ManagerNotificationPage from "../pages/manager/ManagerNotificationPage";
import ReportsPage from "../pages/manager/ReportsPage";
import FloorOccupancyPage from "../pages/manager/FloorOccupancyPage";
import ParkingStructurePage from "../pages/parking/ParkingStructurePage";
import ManagerPricingRulesPage from "../pages/manager/ManagerPricingRulesPage";
import PricingPolicyPage from "../pages/manager/PricingPolicyPage";
import StaffShiftPage from "../pages/manager/StaffShiftPage";
import AdminLayout from "../admin/AdminLayout";
import AdminOverview from "../admin/pages/AdminOverview";
import AdminUsers from "../admin/pages/AdminUsers";
import AdminGlobalSettings from "../admin/pages/AdminGlobalSettings";
import AdminBuildings from "../admin/pages/AdminBuildings";
import AdminOperations from "../admin/pages/AdminOperations";
import AdminHealth from "../admin/pages/AdminHealth";
import AdminActivityLogs from "../admin/pages/AdminActivityLogs";
import AdminAccount from "../admin/pages/AdminAccount";
import PaymentResultPage from "../pages/payment/PaymentResultPage";
import PaymentMockPage from "../pages/payment/PaymentMockPage";

const MAP_LOT = "/map3d?level=lot";
const DRIVER_REDIRECTS = {
  map: MAP_LOT,
  "find-parking": MAP_LOT,
  "parking-slots": MAP_LOT,
  "find-building": MAP_LOT,
  "parking-map": MAP_LOT,
  booking: MAP_LOT,
  "package-booking": MAP_LOT,
  bookings: "/account/trips",
  "current-session": "/account/trips",
  "session-history": "/account/trips",
  payments: "/account/payments",
  vehicles: "/account/vehicles",
  requests: "/account/support",
  notifications: "/account/notifications",
  profile: "/account/profile",
  settings: "/account/profile",
};

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><Map3DPage intro /></Suspense>} />

        <Route element={<PublicLayout />}>
          <Route path="/parking-info" element={<Navigate to="/public-slots" replace />} />
          <Route path="/public-slots" element={<PublicSlotListPage />} />
        </Route>

        <Route path="/login" element={<CustomerLoginPage />} />
        {/* Cổng đăng nhập nội bộ (admin / quản lý / nhân viên), tách khỏi trang khách. */}
        <Route path="/portal/login" element={<StaffLoginPage />} />
        <Route path="/portal/forgot-password" element={<ForgotPasswordPage variant="portal" />} />
        <Route path="/portal" element={<Navigate to="/portal/login" replace />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage variant="customer" />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/map3d" element={<Suspense fallback={null}><Map3DPage /></Suspense>} />
        <Route path="/map3d/preview" element={<Suspense fallback={null}><LotPreviewPage /></Suspense>} />
        <Route path="/payment/result" element={<PaymentResultPage />} />
        <Route path="/payment/mock" element={<PaymentMockPage />} />

        <Route element={<ProtectedRoute allowedRoles={["DRIVER"]} />}>
          <Route path="/account/:tab?" element={<Suspense fallback={null}><AccountPage /></Suspense>} />
          {/* Cổng /driver cũ đã gộp vào /account (xem lại, quản lý) và bản đồ 3D (đặt chỗ);
              giữ redirect để link cũ / bookmark / email cũ không vỡ. */}
          <Route path="/driver" element={<Navigate to="/account" replace />} />
          {Object.entries(DRIVER_REDIRECTS).map(([from, to]) => (
            <Route key={from} path={`/driver/${from}`} element={<Navigate to={to} replace />} />
          ))}
          <Route path="/driver/*" element={<Navigate to="/account" replace />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["STAFF", "MANAGER", "ADMIN"]} />}>
          <Route path="/staff" element={<RolePortalLayout portal="staff" />}>
            <Route index element={<StaffDashboard />} />
            <Route path="gate" element={<StaffGatePage />} />
            <Route path="scan" element={<RequireStaffPermission perm="GATE_OPERATE"><UnifiedQrScanPage /></RequireStaffPermission>} />
            <Route path="entry" element={<StaffGatePage />} />
            <Route path="exit" element={<StaffGatePage />} />
            <Route path="qr" element={<Navigate to="/staff/entry" replace />} />
            <Route path="ocr" element={<Navigate to="/staff/entry" replace />} />
            <Route path="ocr-correction" element={<Navigate to="/staff/exceptions" replace />} />
            <Route path="sessions" element={<ParkingSessionPage />} />
            <Route path="payments" element={<RequireStaffPermission perm="COLLECT_PAYMENT"><PaymentProcessingPage /></RequireStaffPermission>} />
            <Route path="requests" element={<Navigate to="/staff/notifications?tab=requests" replace />} />
            <Route path="exceptions" element={<RequireStaffPermission perm="HANDLE_EXCEPTION"><ExceptionCasePage /></RequireStaffPermission>} />
            <Route path="floor-occupancy" element={<FloorOccupancyPage />} />
            <Route path="notifications" element={<StaffNotificationPage />} />
            <Route path="settings" element={<AdminAccount />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["MANAGER", "ADMIN"]} />}>
          <Route path="/manager" element={<RolePortalLayout portal="manager" />}>
            <Route index element={<ManagerDashboard />} />
            <Route path="parking-structure" element={<ParkingStructurePage />} />
            <Route path="buildings" element={<Navigate to="/manager/parking-structure" replace />} />
            <Route path="floors" element={<Navigate to="/manager/parking-structure" replace />} />
            <Route path="zones" element={<Navigate to="/manager/parking-structure" replace />} />
            <Route path="parking-slots" element={<Navigate to="/manager/parking-structure" replace />} />
            <Route path="gates" element={<Navigate to="/manager/parking-structure" replace />} />
            {/* Loại xe là danh mục dùng chung, chỉ admin sửa (Thông số chung → Loại xe). */}
            <Route path="vehicle-types" element={<Navigate to="/manager" replace />} />
            <Route path="pricing-rules" element={<ManagerPricingRulesPage />} />
            <Route path="pricing-policies" element={<PricingPolicyPage />} />
            <Route path="staff-shifts" element={<StaffShiftPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/revenue" element={<Navigate to="/manager/reports" replace />} />
            <Route path="notifications" element={<ManagerNotificationPage />} />
            <Route path="settings" element={<AdminAccount />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="roles" element={<Navigate to="/admin/users" replace />} />
            <Route path="buildings" element={<AdminBuildings />} />
            <Route path="global-settings" element={<AdminGlobalSettings />} />
            <Route path="pricing-rules" element={<Navigate to="/admin/global-settings?tab=pricing" replace />} />
            <Route path="system-config" element={<Navigate to="/admin/global-settings" replace />} />
            <Route path="operations" element={<AdminOperations />} />
            <Route path="health" element={<AdminHealth />} />
            <Route path="activity-logs" element={<AdminActivityLogs />} />
            {/* Cấu trúc bãi (tầng/khu/chỗ/cổng) do quản lý từng bãi phụ trách. */}
            <Route path="parking-structure" element={<Navigate to="/admin/buildings" replace />} />
            <Route path="settings" element={<AdminAccount />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
