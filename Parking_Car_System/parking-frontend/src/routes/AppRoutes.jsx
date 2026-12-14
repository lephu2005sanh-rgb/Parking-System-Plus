import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
// Ban do 3D (FRS-30) tai rieng: three.js chi tai khi mo trang nay, khong lam nang trang khac.
const Map3DPage = lazy(() => import("../map3d/Map3DPage"));
const AccountPage = lazy(() => import("../account/AccountPage"));
import PublicLayout from "../layouts/PublicLayout";
import PublicSlotListPage from "../pages/public/PublicSlotListPage";
import LoginPage from "../ui/components/LoginPage";
import RegisterPage from "../ui/components/RegisterPage";
import VerifyEmailPage from "../ui/components/VerifyEmailPage";
import ForgotPasswordPage from "../ui/components/ForgotPasswordPage";
import UnauthorizedPage from "../pages/auth/UnauthorizedPage";
import RolePortalLayout from "../ui/components/RolePortalLayout";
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
import VehicleTypePage from "../pages/parking/VehicleTypePage";
import PricingPolicyPage from "../pages/manager/PricingPolicyPage";
import StaffShiftPage from "../pages/manager/StaffShiftPage";
import AdminDashboard from "../pages/admin/AdminDashboard";
import UserManagementPage from "../pages/user/UserManagementPage";
import SystemConfigPage from "../pages/admin/SystemConfigPage";
import ActivityLogPage from "../pages/admin/ActivityLogPage";
import PortalSettingsPage from "../pages/user/PortalSettingsPage";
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

        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/map3d" element={<Suspense fallback={null}><Map3DPage /></Suspense>} />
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
            <Route path="scan" element={<UnifiedQrScanPage />} />
            <Route path="entry" element={<StaffGatePage />} />
            <Route path="exit" element={<StaffGatePage />} />
            <Route path="qr" element={<Navigate to="/staff/entry" replace />} />
            <Route path="ocr" element={<Navigate to="/staff/entry" replace />} />
            <Route path="ocr-correction" element={<Navigate to="/staff/exceptions" replace />} />
            <Route path="sessions" element={<ParkingSessionPage />} />
            <Route path="payments" element={<PaymentProcessingPage />} />
            <Route path="requests" element={<Navigate to="/staff/notifications?tab=requests" replace />} />
            <Route path="exceptions" element={<ExceptionCasePage />} />
            <Route path="floor-occupancy" element={<FloorOccupancyPage />} />
            <Route path="notifications" element={<StaffNotificationPage />} />
            <Route path="settings" element={<PortalSettingsPage portal="staff" />} />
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
            <Route path="vehicle-types" element={<VehicleTypePage />} />
            <Route path="pricing-policies" element={<PricingPolicyPage />} />
            <Route path="staff-shifts" element={<StaffShiftPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/revenue" element={<Navigate to="/manager/reports" replace />} />
            <Route path="notifications" element={<ManagerNotificationPage />} />
            <Route path="settings" element={<PortalSettingsPage portal="manager" />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
          <Route path="/admin" element={<RolePortalLayout portal="admin" />}>
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="roles" element={<Navigate to="/admin/users" replace />} />
            <Route path="system-config" element={<SystemConfigPage />} />
            <Route path="activity-logs" element={<ActivityLogPage />} />
            <Route path="parking-structure" element={<ParkingStructurePage />} />
            <Route path="settings" element={<PortalSettingsPage portal="admin" />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
