// Hàm/hook dùng chung cho các trang xác thực (tách khỏi AuthShell.jsx để fast refresh hoạt động).
import { useEffect, useState } from "react";

/** Độ mạnh mật khẩu 0–4 (độ dài + đa dạng ký tự). */
export function passwordScore(pw) {
  if (!pw) return 0;
  let s = pw.length >= 6 ? 1 : 0;
  if (pw.length >= 10) s += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s += 1;
  return Math.min(4, s);
}

/** Đếm ngược (giây) cho nút "Gửi lại mã". */
export function useCountdown(initial = 0) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft];
}

/** Ghi nhớ tên đăng nhập (chỉ tên, không lưu mật khẩu) theo từng cổng. */
export function useRememberedUsername(scope) {
  const key = `ps.remember.${scope}`;
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  const remember = (on, username) => {
    if (on && username) localStorage.setItem(key, username);
    else localStorage.removeItem(key);
  };
  return [saved || "", remember];
}

export function errorMessage(err, fallback) {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.isAxiosError && !err.response) return "Không kết nối được máy chủ. Thử lại sau.";
  return err?.response ? fallback : err?.message || fallback;
}
