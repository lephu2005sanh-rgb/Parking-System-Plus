// Danh mục quyền phụ của nhân viên + hook đọc quyền của tài khoản đang đăng nhập.
// Backend vẫn là nơi chặn thật (403); phía giao diện chỉ ẩn / khoá nút cho đỡ bấm nhầm.
import { useEffect, useState } from "react";

export const STAFF_PERMISSIONS = [
  { key: "GATE_OPERATE", label: "Cho xe vào / ra", desc: "Quét QR, quét hoặc nhập biển số, ghi nhận xe vào ra cổng." },
  { key: "COLLECT_PAYMENT", label: "Thu tiền", desc: "Tạo và xác nhận khoản phí gửi xe, tiền cọc." },
  { key: "REFUND", label: "Hoàn tiền", desc: "Hoàn lại khoản khách đã thanh toán." },
  { key: "HANDLE_EXCEPTION", label: "Xử lý ngoại lệ", desc: "Báo / xử lý sự cố, sửa biển số OCR, cho xe ra thủ công." },
  { key: "HANDLE_REQUEST", label: "Xử lý yêu cầu khách", desc: "Nhận, giải quyết và đóng yêu cầu hỗ trợ." },
];

const STORAGE_KEY = "staffPermissions";
const EVENT = "pk-staff-permissions";

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Lưu quyền vừa tải (RolePortalLayout gọi) để mọi trang đọc được ngay. */
export function storeStaffPermissions(perms) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(perms || {}));
  window.dispatchEvent(new Event(EVENT));
}

/** Chưa tải được thì coi như có quyền (backend vẫn chặn nếu thật sự bị tắt). */
export function can(perms, key) {
  return !perms || perms[key] !== false;
}

export function useStaffPermissions() {
  const [perms, setPerms] = useState(read);
  useEffect(() => {
    const sync = () => setPerms(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return { perms, can: (key) => can(perms, key) };
}
