import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getRole, getToken } from "../utils/auth";
import { loginPathFor, normalizeRole } from "../utils/authSession";

export default function ProtectedRoute({ allowedRoles }) {
  const location = useLocation();
  const token = getToken();
  const role = normalizeRole(getRole());

  if (!token) {
    // Khu vực nội bộ → cổng đăng nhập nội bộ; khu vực khách → trang đăng nhập khách. Nhớ trang định vào.
    return (
      <Navigate
        to={loginPathFor(allowedRoles)}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
