// Phiên đăng nhập dùng chung cho 2 cổng: khách hàng (/login, form trong bản đồ 3D) và nội bộ (/portal/login).
// Mỗi cổng chỉ nhận đúng loại tài khoản của mình; đăng nhập nhầm cổng thì chỉ đường sang cổng kia.

export const CUSTOMER_LOGIN = "/login";
export const PORTAL_LOGIN = "/portal/login";

/** Vai trò vận hành bãi (đăng nhập ở cổng nội bộ). */
export const STAFF_ROLES = ["ADMIN", "MANAGER", "STAFF"];

export function normalizeRole(raw) {
  return String(raw || "").replace("ROLE_", "").toUpperCase();
}

export function isStaffRole(raw) {
  const role = normalizeRole(raw);
  return STAFF_ROLES.some((r) => role.includes(r));
}

/** Trang chủ theo vai trò sau khi đăng nhập. */
export function routeForRole(raw) {
  const role = normalizeRole(raw);
  if (role.includes("ADMIN")) return "/admin";
  if (role.includes("MANAGER")) return "/manager";
  if (role.includes("STAFF")) return "/staff";
  return "/account";
}

/** Trang đăng nhập phù hợp cho một khu vực cần quyền (dùng khi chưa đăng nhập). */
export function loginPathFor(allowedRoles) {
  return allowedRoles && allowedRoles.length && allowedRoles.every((r) => STAFF_ROLES.includes(r))
    ? PORTAL_LOGIN
    : CUSTOMER_LOGIN;
}

/** Đọc phản hồi đăng nhập (backend trả nhiều dạng qua các phiên bản) thành 1 object phiên. */
export function readSession(data) {
  const roleList = Array.isArray(data?.roles) ? data.roles : Array.isArray(data?.user?.roles) ? data.user.roles : [];
  const rawRole = data?.role || data?.roleName || roleList[0] || data?.user?.role || "DRIVER";
  return {
    token: data?.token || data?.accessToken || data?.jwt || null,
    role: normalizeRole(rawRole),
    userId: data?.userId || data?.user?.userId || data?.user?.id || null,
    username: data?.username || data?.user?.username || null,
    assignedBuildingId: data?.assignedBuildingId || null,
    assignedBuildingName: data?.assignedBuildingName || "",
  };
}

/** Lưu phiên vào localStorage (giữ đúng các khoá cũ mà toàn bộ app đang đọc). */
export function persistSession(s, storage = localStorage) {
  if (!s.token) throw new Error("Login response missing token");
  storage.setItem("token", s.token);
  storage.setItem("role", s.role);
  if (s.userId) storage.setItem("userId", String(s.userId));
  if (s.username) storage.setItem("username", s.username);
  if (s.assignedBuildingId) {
    storage.setItem("assignedBuildingId", String(s.assignedBuildingId));
    storage.setItem("assignedBuildingName", s.assignedBuildingName || "");
  } else {
    storage.removeItem("assignedBuildingId");
    storage.removeItem("assignedBuildingName");
  }
  // Quyền phụ của tài khoản trước (nếu có) không được dùng cho tài khoản mới; cổng sẽ tải lại.
  storage.removeItem("staffPermissions");
  return routeForRole(s.role);
}

/**
 * Chỗ quay lại sau khi đăng nhập: trang người dùng định vào trước đó (nếu vai trò được phép vào),
 * không thì trang chủ của vai trò.
 */
export function landingAfterLogin(role, from) {
  const home = routeForRole(role);
  if (!from || typeof from !== "string" || !from.startsWith("/") || from.startsWith("//")) return home;
  const area = "/" + (from.split(/[/?#]/)[1] || "");
  const allowed = {
    "/admin": ["ADMIN"],
    "/manager": ["MANAGER", "ADMIN"],
    "/staff": ["STAFF", "MANAGER", "ADMIN"],
    "/account": ["DRIVER"],
  }[area];
  return allowed && allowed.includes(normalizeRole(role)) ? from : home;
}
