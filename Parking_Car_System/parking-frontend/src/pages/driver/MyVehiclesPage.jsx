import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X } from "lucide-react";
import axiosClient from "../../api/axiosClient";
import { vehicleTypeApi } from "../../api/manager/vehicleTypeApi";
import { driverSessionApi } from "../../api/driver/sessionApi";
import { unwrapApiData } from "../../utils/api";
import { formatCurrency, formatDuration } from "./driverPortalUtils";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { Banner } from "../../ui/components/Banner";
import CrossfadeVideo from "./CrossfadeVideo";

function getVehicleTypeId(item) {
  return item?.vehicleTypeId ?? item?.id ?? "";
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function shortDate(value) {
  const d = new Date(value);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

// Icon xe dung chung cho hero-art (94px) va veh-row-icon (20px) — copy dung
// path tu vehicles.html (Claude Design) thay vi lucide's Car de khop silhouette.
function VehicleGlyph(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
      <circle cx="7" cy="17" r="2" />
      <path d="M9 17h6" />
      <circle cx="17" cy="17" r="2" />
    </svg>
  );
}

export default function MyVehiclesPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [vehicles, setVehicles] = useState([]);
  const [vehicleTypes, setVehicleTypes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef(null);
  const [form, setForm] = useState({
    licensePlate: "",
    vehicleTypeId: "",
    color: "",
    brand: "",
    model: "",
    year: "",
    imageUrl: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function loadVehicles() {
      try {
        const [vehiclesRes, typesRes, sessionsRes] = await Promise.allSettled([
          axiosClient.get("/vehicles/my"),
          vehicleTypeApi.getAll(),
          driverSessionApi.getMySessions(),
        ]);
        if (!cancelled) {
          const types = typesRes.status === "fulfilled" ? unwrapApiData(typesRes.value.data, []) : [];
          const vehiclesData = vehiclesRes.status === "fulfilled" ? unwrapApiData(vehiclesRes.value.data, []) : [];
          const sessionsData = sessionsRes.status === "fulfilled" ? unwrapApiData(sessionsRes.value.data, []) : [];
          setVehicles(vehiclesData);
          setVehicleTypes(types);
          setSessions(sessionsData);
          setForm((prev) => ({
            ...prev,
            vehicleTypeId: prev.vehicleTypeId || String(getVehicleTypeId(types[0])),
          }));
        }
      } catch (error) {
        console.error("Failed to load vehicles or vehicle types", error);
        if (!cancelled) {
          setVehicles([]);
          setVehicleTypes([]);
        }
      }
    }

    void loadVehicles();

    return () => {
      cancelled = true;
    };
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      licensePlate: "",
      vehicleTypeId: String(getVehicleTypeId(vehicleTypes[0])),
      color: "",
      brand: "",
      model: "",
      year: "",
      imageUrl: "",
    });
  };

  const openCreate = () => {
    resetForm();
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.vehicleId || item.id);
    setForm({
      licensePlate: item.licensePlate || "",
      vehicleTypeId: String(item.vehicleType?.vehicleTypeId || item.vehicleType?.id || item.vehicleTypeId || getVehicleTypeId(vehicleTypes[0])),
      color: item.color || "",
      brand: item.brand || "",
      model: item.model || "",
      year: item.year || "",
      imageUrl: item.imageUrl || "",
    });
    setFormError("");
    setShowModal(true);
  };

  const handleImageSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingImage(true);
    setFormError("");
    try {
      const body = new FormData();
      body.append("image", file);
      const res = await axiosClient.post("/vehicles/image", body, {
        headers: { "Content-Type": undefined },
      });
      const url = unwrapApiData(res.data, "");
      setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (error) {
      console.error("Failed to upload vehicle image", error);
      setFormError(error.response?.data?.message || "Tải ảnh lên thất bại.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.licensePlate.trim()) {
      setFormError("Biển số xe là bắt buộc.");
      return;
    }
    if (!form.vehicleTypeId) {
      setFormError("Loại xe là bắt buộc. Vui lòng liên hệ quản lý để tạo loại xe trước.");
      return;
    }

    const payload = {
      vehicleTypeId: Number(form.vehicleTypeId),
      licensePlate: form.licensePlate.trim().toUpperCase(),
      brand: form.brand || "Không rõ",
      model: form.model || "Không rõ",
      color: form.color || "",
      imageUrl: form.imageUrl.trim() || null,
    };

    try {
      if (editingId) {
        await axiosClient.put(`/vehicles/${editingId}`, payload);
      } else {
        await axiosClient.post("/vehicles", payload);
      }

      const res = await axiosClient.get("/vehicles/my");
      setVehicles(unwrapApiData(res.data, []));
      setShowModal(false);
      resetForm();
      toast.success(editingId ? "Đã cập nhật xe" : "Đã thêm xe mới");
    } catch (error) {
      console.error("Failed to save vehicle", error);
      setFormError(error.response?.data?.message || "Lưu xe thất bại.");
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: "Vô hiệu hóa xe này?",
      message: "Xe sẽ bị ẩn khỏi các booking mới nhưng lịch sử vẫn được giữ lại.",
      confirmLabel: "Vô hiệu hóa",
      tone: "warning",
    });
    if (!ok) return;

    try {
      await axiosClient.delete(`/vehicles/${id}`);
      const res = await axiosClient.get("/vehicles/my");
      setVehicles(unwrapApiData(res.data, []));
      toast.success("Đã vô hiệu hóa xe");
    } catch (error) {
      console.error("Failed to delete vehicle", error);
      toast.error(
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Vô hiệu hóa xe thất bại"
      );
    }
  };

  const activeSession = useMemo(
    () => sessions.find((s) => String(s.status || "").toUpperCase() === "ACTIVE") || null,
    [sessions]
  );
  const heroVehicle = useMemo(
    () => (activeSession ? vehicles.find((v) => v.licensePlate === activeSession.licensePlate) : null),
    [vehicles, activeSession]
  );
  const otherVehicles = useMemo(
    () => vehicles.filter((v) => !heroVehicle || (v.vehicleId || v.id) !== (heroVehicle.vehicleId || heroVehicle.id)),
    [vehicles, heroVehicle]
  );

  // Phien gan nhat theo tung bien so — dung de suy ra trang thai/badge va cot
  // "bai · ngay" that cho moi xe trong danh sach "Xe khac" (khong bia du lieu).
  const latestSessionByPlate = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      const plate = s.licensePlate;
      if (!plate || !s.entryTime) continue;
      const existing = map.get(plate);
      if (!existing || new Date(s.entryTime) > new Date(existing.entryTime)) {
        map.set(plate, s);
      }
    }
    return map;
  }, [sessions]);

  const [detailItem, setDetailItem] = useState(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 9;
  const paged = useMemo(() => otherVehicles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [otherVehicles, page]);
  const totalPages = Math.max(1, Math.ceil(otherVehicles.length / PAGE_SIZE));

  const inputClass =
    "w-full rounded-xl border border-border bg-muted px-3 py-2.5 text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10";

  return (
    <div className="relative w-full space-y-5">
      <CrossfadeVideo
        className="fixed inset-0 z-0 size-full grayscale contrast-[1.15] brightness-[.6]"
        src="/media/driver/bg-ambient.mp4"
      />
      <div className="relative z-10 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="dash-hero-eyebrow font-mono text-[11px] uppercase tracking-widest">Tài khoản / Xe của tôi</p>
            <h1 className="dash-hero-title mt-2 text-2xl font-extrabold tracking-tight">Xe của tôi</h1>
            <p className="dash-hero-desc mt-1 text-xs">
              Quản lý các xe đã đăng ký, đặt xe mặc định cho lần đặt chỗ tiếp theo.
            </p>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={openCreate} title="Thêm xe"
              className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
              <Plus size={18} />
            </button>
            <button type="button" onClick={() => navigate("/driver/booking")} title="Đặt chỗ"
              className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="3" width="18" height="18" /><path d="M9 17V7h4a3 3 0 0 1 0 6H9" /></svg>
            </button>
            <button type="button" onClick={() => navigate("/driver/profile")} title="Hồ sơ"
              className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></svg>
            </button>
          </div>
        </div>

        {heroVehicle && activeSession && (
          <div className="hero-veh">
            <div className="hero-art">
              {heroVehicle.imageUrl ? <img src={heroVehicle.imageUrl} alt={heroVehicle.licensePlate} /> : <VehicleGlyph />}
            </div>
            <div className="hero-main">
              <div className="hero-top">
                <div style={{ cursor: "pointer" }} onClick={() => setDetailItem(heroVehicle)}>
                  <div className="hero-eyebrow">Xe mặc định · đang trong bãi</div>
                  <div className="hero-plate">{heroVehicle.licensePlate}</div>
                  <div className="hero-model">
                    {[heroVehicle.brand, heroVehicle.model].filter(Boolean).join(" ") || "Xe"}
                    {heroVehicle.color ? ` · ${heroVehicle.color}` : ""}
                  </div>
                </div>
                <span className="badge b-active">Đang đỗ</span>
              </div>
              <div className="hero-live">
                <div className="hero-cell">
                  <div className="hero-cell-label">Bãi đỗ</div>
                  <div className="hero-cell-val soft">{activeSession.buildingName || "—"}</div>
                </div>
                <div className="hero-cell">
                  <div className="hero-cell-label">Vị trí</div>
                  <div className="hero-cell-val">{activeSession.slotCode || "—"}</div>
                </div>
                <div className="hero-cell">
                  <div className="hero-cell-label">Đã đỗ</div>
                  <div className="hero-cell-val">
                    {formatDuration(activeSession.entryTime || activeSession.startTime, new Date().toISOString())}
                  </div>
                </div>
                <div className="hero-cell">
                  <div className="hero-cell-label">Tạm tính</div>
                  <div className="hero-cell-val">
                    {activeSession.calculatedFee != null ? formatCurrency(activeSession.calculatedFee) : "—"}
                  </div>
                </div>
              </div>
              <div className="hero-actions">
                <button type="button" className="btn btn-pri" onClick={() => navigate("/driver/current-session")}>
                  Xem phiên hiện tại
                </button>
                <button type="button" className="btn btn-sec" onClick={() => navigate("/driver/payments")}>
                  Kết thúc &amp; thanh toán
                </button>
                <button type="button" className="btn btn-sec" style={{ flex: 0, padding: "12px 16px" }} onClick={() => openEdit(heroVehicle)}>
                  Sửa
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="section-head">
          <h2>{heroVehicle ? "Xe khác" : "Xe của bạn"}</h2>
          <span>{otherVehicles.length} / tối đa 5 xe</span>
        </div>

        <div className="veh-list">
          {otherVehicles.length === 0 ? (
            <div className="sess-empty">Chưa có xe nào được đăng ký.</div>
          ) : (
            paged.map((item) => {
              const id = item.vehicleId || item.id;
              const latest = latestSessionByPlate.get(item.licensePlate);
              const inactive = item.isActive === false || item.status === "INACTIVE";
              const pending = !inactive && latest && String(latest.status || "").toUpperCase() === "WAITING_PAYMENT";
              const badgeClass = inactive || !pending ? "b-cancel" : "b-pending";
              const badgeLabel = inactive ? "Ngưng hoạt động" : pending ? "Chờ thanh toán" : "Rảnh";
              const typeName = item.vehicleType?.name || item.vehicleTypeName || item.vehicleType || "Xe";
              const displayName = [item.brand, item.model].filter(Boolean).join(" ") || typeName;

              return (
                <div className="veh-row" key={id} style={{ cursor: "pointer" }} onClick={() => setDetailItem(item)}>
                  <div className="veh-row-icon">
                    {item.imageUrl ? <img src={item.imageUrl} alt={item.licensePlate} /> : <VehicleGlyph />}
                  </div>
                  <div>
                    <div className="veh-row-plate">{item.licensePlate}</div>
                    <div className="veh-row-sub">
                      {displayName}{item.color ? ` · ${item.color}` : ""}
                    </div>
                  </div>
                  <div>
                    <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
                  </div>
                  <div className="veh-row-mono">
                    {latest ? `${latest.buildingName || "—"} · ${shortDate(latest.entryTime)}` : "Chưa sử dụng"}
                  </div>
                  <div className="veh-row-acts">
                    <button type="button" className="btn" onClick={(event) => { event.stopPropagation(); navigate("/driver/booking"); }}>Đặt chỗ</button>
                    <button type="button" className="btn" onClick={(event) => { event.stopPropagation(); openEdit(item); }}>Sửa</button>
                    <button type="button" className="btn danger" onClick={(event) => { event.stopPropagation(); handleDelete(id); }}>Xoá</button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="pager">
            <div className="pager-info">
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, otherVehicles.length)} / {otherVehicles.length} xe
            </div>
            <div className="pager-pages">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button key={p} type="button" className={`pager-page ${p === page ? "active" : ""}`} onClick={() => setPage(p)}>
                  {p}
                </button>
              ))}
            </div>
            <div className="pager-nav">
              <button type="button" className="pager-btn" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </button>
              <button type="button" className="pager-btn" disabled={page === totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Sau
              </button>
            </div>
          </div>
        )}

        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-semibold text-foreground">
                  {editingId ? "Cập nhật xe" : "Thêm xe mới"}
                </h3>
                <button
                  onClick={() => { setShowModal(false); resetForm(); }}
                  className="rounded-lg p-1.5 transition-colors hover:bg-muted"
                >
                  <X size={16} className="text-muted-foreground" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {formError && <Banner tone="error">{formError}</Banner>}

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">Biển số xe *</label>
                  <input
                    required
                    value={form.licensePlate}
                    onChange={(event) => setForm((prev) => ({ ...prev, licensePlate: event.target.value }))}
                    placeholder="51L-666.66"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-foreground">Loại xe</label>
                    <select
                      value={form.vehicleTypeId}
                      onChange={(event) => setForm((prev) => ({ ...prev, vehicleTypeId: event.target.value }))}
                      className={inputClass}
                    >
                      <option value="">Chọn loại</option>
                      {vehicleTypes.map((item) => (
                        <option key={getVehicleTypeId(item)} value={getVehicleTypeId(item)}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-foreground">Năm SX</label>
                    <input
                      value={form.year}
                      onChange={(event) => setForm((prev) => ({ ...prev, year: event.target.value }))}
                      placeholder="2024"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">Hãng xe</label>
                  <input
                    value={form.brand}
                    onChange={(event) => setForm((prev) => ({ ...prev, brand: event.target.value }))}
                    placeholder="Toyota"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">Mẫu xe</label>
                  <input
                    value={form.model}
                    onChange={(event) => setForm((prev) => ({ ...prev, model: event.target.value }))}
                    placeholder="Camry"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">Màu sắc</label>
                  <input
                    value={form.color}
                    onChange={(event) => setForm((prev) => ({ ...prev, color: event.target.value }))}
                    placeholder="Bạc"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground">Ảnh xe</label>
                  <div className="flex items-center gap-3">
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden border border-border bg-muted">
                      {form.imageUrl ? (
                        <img src={form.imageUrl} alt="Ảnh xe" className="size-full object-cover" />
                      ) : (
                        <VehicleGlyph className="size-6 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleImageSelect}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingImage}
                          className="rounded-xl border border-border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
                        >
                          {uploadingImage ? "Đang tải lên..." : "Chọn ảnh từ thiết bị"}
                        </button>
                        {form.imageUrl && !uploadingImage && (
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}
                            className="text-xs text-muted-foreground hover:text-destructive"
                          >
                            Xoá ảnh
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">JPG, PNG hoặc WEBP, tối đa 5MB.</p>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => { setShowModal(false); resetForm(); }}
                    className="flex-1 rounded-xl border border-border py-2.5 text-sm transition-colors hover:bg-muted"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    {editingId ? "Cập nhật" : "Thêm xe"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {detailItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setDetailItem(null)}>
            <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-semibold text-foreground">Thông tin xe</h3>
                <button
                  onClick={() => setDetailItem(null)}
                  className="rounded-lg p-1.5 transition-colors hover:bg-muted"
                >
                  <X size={16} className="text-muted-foreground" />
                </button>
              </div>

              <div className="mb-4 flex items-center gap-4">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden border border-border bg-muted">
                  {detailItem.imageUrl ? (
                    <img src={detailItem.imageUrl} alt={detailItem.licensePlate} className="size-full object-cover" />
                  ) : (
                    <VehicleGlyph className="size-8 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-xl font-bold text-foreground">{detailItem.licensePlate}</p>
                  <p className="text-sm text-muted-foreground">
                    {[detailItem.brand, detailItem.model].filter(Boolean).join(" ") || "Xe"}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Loại xe</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {detailItem.vehicleType?.name || detailItem.vehicleTypeName || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Năm SX</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{detailItem.year || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Màu sắc</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{detailItem.color || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Trạng thái</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {detailItem.isActive === false ? "Ngưng hoạt động" : "Hoạt động"}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="flex-1 rounded-xl border border-border py-2.5 text-sm transition-colors hover:bg-muted"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => { const item = detailItem; setDetailItem(null); openEdit(item); }}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Sửa thông tin
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
