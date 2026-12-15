import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient";
import { useToast } from "../../ui/components/Toast";
import { Alert, Avatar, Badge, Card, Field, PageHead } from "../AdminUi";
import { getRole } from "../../utils/auth";
import { apiError, fmtDateTime, initials, roleMeta, unwrap } from "../adminKit";

const EMPTY_PW = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function AdminAccount() {
  const toast = useToast();
  const [me, setMe] = useState(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "" });
  const [pw, setPw] = useState(EMPTY_PW);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");

  useEffect(() => {
    axiosClient
      .get("/users/me")
      .then((r) => {
        const data = unwrap(r.data, null);
        setMe(data);
        setForm({ fullName: data?.fullName || "", email: data?.email || "", phone: data?.phone || "" });
      })
      .catch((err) => setError(apiError(err, "Không tải được thông tin tài khoản")));
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setSaving("profile");
    try {
      const r = await axiosClient.put("/users/me", { ...form, phone: form.phone || null });
      setMe(unwrap(r.data, me));
      toast.success("Đã lưu thông tin");
    } catch (err) {
      toast.error(apiError(err, "Không lưu được"));
    } finally {
      setSaving("");
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    if (pw.newPassword.length < 6) return toast.error("Mật khẩu mới tối thiểu 6 ký tự");
    if (pw.newPassword !== pw.confirmPassword) return toast.error("Xác nhận mật khẩu không khớp");
    setSaving("pw");
    try {
      await axiosClient.put("/users/me/password", pw);
      setPw(EMPTY_PW);
      toast.success("Đã đổi mật khẩu");
    } catch (err) {
      toast.error(apiError(err, "Không đổi được mật khẩu"));
    } finally {
      setSaving("");
    }
    return undefined;
  }

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setP = (k) => (e) => setPw((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <PageHead title="Tài khoản" subtitle="Thông tin cá nhân và bảo mật của bạn" />
      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      <div className="ad-grid halves" style={{ alignItems: "start" }}>
        <Card title="Thông tin cá nhân">
          {me && (
            <div className="ad-user" style={{ marginBottom: 18 }}>
              <Avatar text={initials(me.fullName || me.username)} />
              <div>
                <b>@{me.username}</b>
                <small>Tạo lúc {fmtDateTime(me.createdAt)}</small>
              </div>
              <span style={{ marginLeft: "auto" }}><Badge tone={roleMeta(me.role || me.roleName || getRole()).tone}>{roleMeta(me.role || me.roleName || getRole()).label}</Badge></span>
            </div>
          )}
          <form className="ad-form" onSubmit={saveProfile}>
            <Field label="Họ tên"><input className="ad-input" value={form.fullName} onChange={setF("fullName")} required /></Field>
            <Field label="Email"><input className="ad-input" type="email" value={form.email} onChange={setF("email")} required /></Field>
            <Field label="Điện thoại"><input className="ad-input" value={form.phone} onChange={setF("phone")} /></Field>
            <div><button type="submit" className="ad-btn primary" disabled={!me || saving === "profile"}>{saving === "profile" ? "Đang lưu…" : "Lưu thông tin"}</button></div>
          </form>
        </Card>

        <Card title="Đổi mật khẩu" subtitle="Nên dùng mật khẩu riêng, không dùng chung với tài khoản khác">
          <form className="ad-form" onSubmit={changePassword}>
            <Field label="Mật khẩu hiện tại">
              <input className="ad-input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={setP("currentPassword")} required />
            </Field>
            <Field label="Mật khẩu mới" hint="Tối thiểu 6 ký tự">
              <input className="ad-input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={setP("newPassword")} required />
            </Field>
            <Field label="Nhập lại mật khẩu mới">
              <input className="ad-input" type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={setP("confirmPassword")} required />
            </Field>
            <div><button type="submit" className="ad-btn primary" disabled={saving === "pw"}>{saving === "pw" ? "Đang đổi…" : "Đổi mật khẩu"}</button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
