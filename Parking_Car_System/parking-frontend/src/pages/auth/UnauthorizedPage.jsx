import { Link, useNavigate } from "react-router-dom";
import { getRole, getToken, logout } from "../../utils/auth";
import { PORTAL_LOGIN, CUSTOMER_LOGIN, isStaffRole, routeForRole } from "../../utils/authSession";
import { AuthShell } from "./AuthShell";

/** 403: đã đăng nhập nhưng vai trò không được vào trang này. */
export default function UnauthorizedPage() {
  const navigate = useNavigate();
  const role = getToken() ? getRole() : null;
  const staff = isStaffRole(role);

  const switchAccount = () => {
    logout();
    navigate(staff ? PORTAL_LOGIN : CUSTOMER_LOGIN, { replace: true });
  };

  return (
    <AuthShell
      variant={staff ? "portal" : "customer"}
      heroTitle="Không có quyền truy cập"
      heroText="Trang này dành cho vai trò khác."
      title="Bạn không vào được trang này"
      subtitle="Tài khoản hiện tại không có quyền xem trang bạn vừa mở."
    >
      <div className="as-form">
        {role ? (
          <>
            <Link to={routeForRole(role)} className="as-submit" style={{ textAlign: "center" }}>Về trang của tôi</Link>
            <button type="button" className="as-link-btn" onClick={switchAccount} style={{ justifySelf: "center" }}>
              Đăng nhập bằng tài khoản khác
            </button>
          </>
        ) : (
          <Link to="/" className="as-submit" style={{ textAlign: "center" }}>Về trang chủ</Link>
        )}
      </div>
    </AuthShell>
  );
}
