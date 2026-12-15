import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban, Box, ChevronRight, Edit2, Plus,
  Search, X,
} from "lucide-react";
import { buildingApi } from "../../api/manager/buildingApi";
import { floorApi, floorLayoutApi } from "../../api/manager/floorApi";
import { zoneApi } from "../../api/manager/zoneApi";
import { parkingSlotApi } from "../../api/manager/parkingSlotApi";
import { vehicleTypeApi } from "../../api/manager/vehicleTypeApi";
import { gateApi } from "../../api/manager/gateApi";
import {
  ManagerCell, ManagerDataTable, ManagerEmptyState, ManagerField, ManagerForm, ManagerInput,
  ManagerPageHeader, ManagerPrimaryButton, ManagerRow, ManagerSecondaryButton,
  ManagerSelect, ManagerStatBar,
} from "../../ui/components/manager/ManagerUi";
import { unwrapApiData } from "../../utils/api";
import { getAssignedBuildingId, getRole } from "../../utils/auth";
import { useToast } from "../../ui/components/Toast";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import Dropdown from "../../ui/components/Dropdown";

function getBuildingId(item) { return item?.buildingId ?? item?.id; }
function getFloorId(item) { return item?.floorId ?? item?.id; }
function getZoneId(item) { return item?.zoneId ?? item?.id; }
function normalizeTime(value) { return value?.slice(0, 5) || ""; }

const FLOOR_ORDER = ["B3", "B2", "B1", "G", "1F", "2F", "3F", "4F", "5F"];

function mapFloorLabel(floor) {
  const floorNumber = Number(floor.floorNumber);
  if (Number.isNaN(floorNumber)) return floor.name || `Tầng ${getFloorId(floor)}`;
  if (floorNumber < 0) return `B${Math.abs(floorNumber)}`;
  if (floorNumber === 0) return "G";
  return `${floorNumber}F`;
}

function statusColor(status) {
  if (status === "AVAILABLE") return "bg-emerald-400/90 hover:bg-emerald-500";
  if (status === "OCCUPIED") return "bg-rose-400/90";
  if (status === "RESERVED") return "bg-amber-400/90";
  return "bg-slate-400/90";
}

const TONE_TEXT = {
  emerald: "text-emerald-600 dark:text-emerald-300",
  amber: "text-amber-600 dark:text-amber-300",
  rose: "text-rose-600 dark:text-rose-300",
  blue: "text-blue-600 dark:text-blue-300",
  violet: "text-violet-600 dark:text-violet-300",
  slate: "text-muted-foreground",
};
function toneText(tone) { return TONE_TEXT[tone] || TONE_TEXT.slate; }

const SLOT_STATUS_LABELS = { AVAILABLE: "Còn trống", OCCUPIED: "Đang có xe", RESERVED: "Đã đặt trước", MAINTENANCE: "Bảo trì" };
const GATE_TYPE_LABELS = { ENTRY: "Cổng vào", EXIT: "Cổng ra", BOTH: "Cả hai" };
const SLOT_SIZE_LABELS = { SMALL: "Nhỏ", MEDIUM: "Vừa", LARGE: "Lớn" };

const SLOT_PAGE_SIZE = 10;

export default function ParkingStructurePage() {
  const toast = useToast();
  const confirm = useConfirm();
  const isManager = getRole() === "MANAGER";
  const assignedBuildingId = getAssignedBuildingId();
  const [buildings, setBuildings] = useState([]);
  const [floors, setFloors] = useState([]);
  const [zones, setZones] = useState([]);
  const [slots, setSlots] = useState([]);
  const [vehicleTypes, setVehicleTypes] = useState([]);
  const [gates, setGates] = useState([]);

  // Drill-down selection cho dieu huong Toa nha → Tang → Zone → Slot.
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [selectedFloorId, setSelectedFloorId] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState("");
  const [slotPage, setSlotPage] = useState(1);
  const [filterSlotSearch, setFilterSlotSearch] = useState("");
  const [filterSlotStatus, setFilterSlotStatus] = useState("all");
  const slotListRef = useRef(null);

  // Modals: 1 bo state rieng cho tung cap, field cha luon duoc dien san theo
  // dung ngu canh dang xem.
  const [buildingModal, setBuildingModal] = useState(null); // { editingId, form } | null
  const [floorModal, setFloorModal] = useState(null);
  const [zoneModal, setZoneModal] = useState(null);
  const [slotModal, setSlotModal] = useState(null);
  const [gateModal, setGateModal] = useState(null);
  // Bản vẽ CAD đã nhập của tầng đang xem (null = chưa có)
  const [layoutByFloor, setLayoutByFloor] = useState({ floorId: null, data: null });

  useEffect(() => {
    void loadAll();
  }, []);

  // Manager chỉ quản lý đúng 1 toà — tự động vào thẳng thay vì bắt chọn giữa
  // danh sách chỉ có 1 item.
  useEffect(() => {
    if (isManager && assignedBuildingId && !selectedBuildingId && buildings.length > 0) {
      selectBuilding(assignedBuildingId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isManager, assignedBuildingId, buildings]);

  async function loadAll() {
    try {
      const [buildingRes, floorRes, zoneRes, slotRes, vehicleTypeRes, gateRes] = await Promise.all([
        buildingApi.getAll(),
        floorApi.getAll(),
        zoneApi.getAll(),
        parkingSlotApi.getAll(),
        vehicleTypeApi.getAll(),
        gateApi.getAll(),
      ]);
      setBuildings(unwrapApiData(buildingRes.data, []));
      setFloors(unwrapApiData(floorRes.data, []));
      setZones(unwrapApiData(zoneRes.data, []));
      setSlots(unwrapApiData(slotRes.data, []));
      setVehicleTypes(unwrapApiData(vehicleTypeRes.data, []));
      setGates(unwrapApiData(gateRes.data, []));
    } catch (error) {
      console.error("Failed to load parking structure data", error);
      toast.error("Không tải được dữ liệu cấu trúc bãi xe");
    }
  }

  // ── Derived: building summaries (tinh tai cho, khong goi API rieng cho tung building) ──
  const buildingSummaries = useMemo(() => {
    const scoped = isManager
      ? buildings.filter((b) => String(getBuildingId(b)) === String(assignedBuildingId))
      : buildings;
    return scoped.map((b) => {
      const bid = getBuildingId(b);
      const bFloorIds = floors
        .filter((f) => String(f.building?.buildingId ?? f.building?.id) === String(bid))
        .map(getFloorId);
      const bZoneIds = zones
        .filter((z) => bFloorIds.some((fid) => String(fid) === String(z.floor?.floorId ?? z.floor?.id)))
        .map(getZoneId);
      const bSlots = slots.filter((s) => bZoneIds.some((zid) => String(zid) === String(s.zone?.zoneId ?? s.zone?.id)));
      const available = bSlots.filter((s) => String(s.status || "").toUpperCase() === "AVAILABLE").length;
      const totalSlots = bSlots.length;
      const occupancy = totalSlots ? Math.round(((totalSlots - available) / totalSlots) * 100) : 0;
      return {
        ...b,
        id: bid,
        floorsCount: bFloorIds.length,
        totalSlots,
        available,
        occupancy,
      };
    });
  }, [buildings, floors, zones, slots]);

  const selectedBuilding = buildingSummaries.find((b) => String(b.id) === String(selectedBuildingId));

  const buildingFloors = useMemo(() => {
    const items = floors
      .filter((f) => String(f.building?.buildingId ?? f.building?.id) === String(selectedBuildingId))
      .map((f) => ({ ...f, id: getFloorId(f), label: mapFloorLabel(f) }));
    return items.sort((a, b) => {
      const aIndex = FLOOR_ORDER.indexOf(a.label);
      const bIndex = FLOOR_ORDER.indexOf(b.label);
      if (aIndex >= 0 && bIndex >= 0) return aIndex - bIndex;
      if (aIndex >= 0) return -1;
      if (bIndex >= 0) return 1;
      return String(a.label).localeCompare(String(b.label));
    });
  }, [floors, selectedBuildingId]);

  const resolvedFloorId = useMemo(() => {
    if (!buildingFloors.length) return "";
    if (buildingFloors.some((f) => String(f.id) === String(selectedFloorId))) return String(selectedFloorId);
    return String(buildingFloors[0].id);
  }, [buildingFloors, selectedFloorId]);

  const selectedFloor = buildingFloors.find((f) => String(f.id) === String(resolvedFloorId));

  // Bản vẽ CAD do admin nhập (trang Admin → Bãi xe); quản lý chỉ xem 3D.
  function loadFloorLayout(floorId) {
    return floorLayoutApi.get(floorId)
      .then((res) => ({ floorId, data: unwrapApiData(res.data, null) }))
      .catch(() => ({ floorId, data: null })); // 404 = tầng chưa có bản vẽ
  }

  useEffect(() => {
    if (!resolvedFloorId) return undefined;
    let alive = true;
    loadFloorLayout(resolvedFloorId).then((v) => { if (alive) setLayoutByFloor(v); });
    return () => { alive = false; };
  }, [resolvedFloorId]);
  const floorLayout = layoutByFloor.floorId === resolvedFloorId ? layoutByFloor.data : null;


  const buildingGates = useMemo(
    () => gates
      .filter((g) => String(g.building?.buildingId ?? g.building?.id) === String(selectedBuildingId))
      .map((g) => ({ ...g, id: g.gateId ?? g.id }))
      .sort((a, b) => (a.gateCode || "").localeCompare(b.gateCode || "")),
    [gates, selectedBuildingId]
  );

  const floorZones = useMemo(
    () => zones
      .filter((z) => String(z.floor?.floorId ?? z.floor?.id) === String(resolvedFloorId))
      .map((z) => ({ ...z, id: getZoneId(z) }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "")),
    [zones, resolvedFloorId]
  );

  const selectedZone = floorZones.find((z) => String(z.id) === String(selectedZoneId));

  const zoneSlots = useMemo(() => {
    const q = filterSlotSearch.toLowerCase();
    return slots
      .filter((s) => String(s.zone?.zoneId ?? s.zone?.id) === String(selectedZoneId))
      .filter((s) => {
        if (filterSlotStatus !== "all" && String(s.status || "").toLowerCase() !== filterSlotStatus) return false;
        if (q && !String(s.slotCode || "").toLowerCase().includes(q)) return false;
        return true;
      })
      .map((s) => ({ ...s, id: s.slotId ?? s.id }))
      .sort((a, b) => (a.slotCode || "").localeCompare(b.slotCode || ""));
  }, [slots, selectedZoneId, filterSlotSearch, filterSlotStatus]);

  const zoneSlotCounts = useMemo(() => {
    const all = slots.filter((s) => String(s.zone?.zoneId ?? s.zone?.id) === String(selectedZoneId));
    return {
      available: all.filter((s) => String(s.status || "").toUpperCase() === "AVAILABLE").length,
      occupied: all.filter((s) => String(s.status || "").toUpperCase() === "OCCUPIED").length,
      reserved: all.filter((s) => String(s.status || "").toUpperCase() === "RESERVED").length,
      total: all.length,
    };
  }, [slots, selectedZoneId]);

  const pagedZoneSlots = useMemo(
    () => zoneSlots.slice((slotPage - 1) * SLOT_PAGE_SIZE, slotPage * SLOT_PAGE_SIZE),
    [zoneSlots, slotPage]
  );
  const totalSlotPages = Math.max(1, Math.ceil(zoneSlots.length / SLOT_PAGE_SIZE));

  function handleSlotPage(page) {
    setSlotPage(page);
    slotListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ── Navigation ──
  function selectBuilding(id) {
    setSelectedBuildingId(String(id));
    setSelectedFloorId("");
    setSelectedZoneId("");
  }
  function backToBuildings() {
    setSelectedBuildingId("");
    setSelectedFloorId("");
    setSelectedZoneId("");
  }
  function selectFloor(id) {
    setSelectedFloorId(String(id));
    setSelectedZoneId("");
  }
  function backToFloor() {
    setSelectedZoneId("");
  }
  function selectZone(id) {
    setSelectedZoneId(String(id));
    setSlotPage(1);
  }

  // ── Building CRUD ──
  function openBuildingModal(item = null) {
    setBuildingModal({
      editingId: item?.id ?? null,
      errors: {},
      form: {
        name: item?.name || "",
        address: item?.address || "",
        phone: item?.phone || "",
        email: item?.email || "",
        description: item?.description || "",
        openTime: normalizeTime(item?.openTime) || "06:00",
        closeTime: normalizeTime(item?.closeTime) || "22:00",
        latitude: item?.latitude != null ? String(item.latitude) : "",
        longitude: item?.longitude != null ? String(item.longitude) : "",
      },
    });
  }

  async function submitBuildingModal(event) {
    event.preventDefault();
    const { editingId, form } = buildingModal;
    const errors = {};
    if (!form.name.trim()) errors.name = "Tên tòa nhà là bắt buộc";
    if (!form.address.trim()) errors.address = "Địa chỉ là bắt buộc";
    if (Object.keys(errors).length > 0) {
      setBuildingModal((m) => ({ ...m, errors }));
      return;
    }
    const payload = {
      name: form.name.trim(),
      address: form.address.trim(),
      phone: form.phone || null,
      email: form.email || null,
      description: form.description || null,
      openTime: `${form.openTime}:00`,
      closeTime: `${form.closeTime}:00`,
      latitude: form.latitude !== "" ? parseFloat(form.latitude) : null,
      longitude: form.longitude !== "" ? parseFloat(form.longitude) : null,
    };
    try {
      if (editingId) await buildingApi.update(editingId, payload);
      else await buildingApi.create(payload);
      setBuildingModal(null);
      toast.success(editingId ? "Đã cập nhật tòa nhà" : "Đã tạo tòa nhà mới");
      await loadAll();
    } catch (error) {
      console.error("Failed to save building", error);
      toast.error(error.response?.data?.message || "Lưu tòa nhà thất bại");
    }
  }

  // Hien thi la "Vo hieu hoa" nhung ham/API van ten "delete" — buildingApi.delete
  // thuc chat goi endpoint /deactivate (vo hieu hoa mem, khong xoa du lieu).
  async function deactivateBuilding(id) {
    const ok = await confirm({
      title: "Vô hiệu hoá tòa nhà?",
      message: "Toàn bộ tầng/zone/slot/cổng bên trong cũng sẽ bị vô hiệu hoá theo, nhưng dữ liệu lịch sử vẫn được giữ lại.",
      confirmLabel: "Vô hiệu hoá",
      tone: "warning",
    });
    if (!ok) return;
    try {
      await buildingApi.delete(id);
      if (String(selectedBuildingId) === String(id)) backToBuildings();
      toast.success("Đã vô hiệu hoá tòa nhà");
      await loadAll();
    } catch (error) {
      console.error("Failed to deactivate building", error);
      toast.error(error.response?.data?.message || "Vô hiệu hoá tòa nhà thất bại");
    }
  }

  // ── Floor CRUD ──
  function openFloorModal(item = null) {
    setFloorModal({
      editingId: item?.id ?? null,
      errors: {},
      form: {
        floorNumber: item?.floorNumber ?? "",
        floorName: item?.name || "",
        capacity: item?.capacity ?? "",
      },
    });
  }

  async function submitFloorModal(event) {
    event.preventDefault();
    const { editingId, form } = floorModal;
    const errors = {};
    if (!form.floorNumber) errors.floorNumber = "Số tầng là bắt buộc";
    if (!form.floorName.trim()) errors.floorName = "Tên tầng là bắt buộc";
    if (Object.keys(errors).length > 0) {
      setFloorModal((m) => ({ ...m, errors }));
      return;
    }
    const payload = {
      buildingId: Number(selectedBuildingId),
      floorNumber: Number(form.floorNumber),
      name: form.floorName.trim(),
      capacity: form.capacity ? Number(form.capacity) : 0,
    };
    try {
      await floorApi.update(editingId, payload);
      setFloorModal(null);
      toast.success("Đã cập nhật tầng");
      await loadAll();
    } catch (error) {
      console.error("Failed to save floor", error);
      toast.error(error.response?.data?.message || "Lưu tầng thất bại");
    }
  }

  // ── Gate CRUD ──
  function openGateModal(item = null) {
    setGateModal({
      editingId: item?.id ?? null,
      errors: {},
      form: {
        gateCode: item?.gateCode || "",
        gateType: item?.gateType || "ENTRY",
      },
    });
  }

  async function submitGateModal(event) {
    event.preventDefault();
    const { editingId, form } = gateModal;
    if (!form.gateCode.trim()) {
      setGateModal((m) => ({ ...m, errors: { gateCode: "Mã cổng là bắt buộc" } }));
      return;
    }
    const payload = {
      buildingId: Number(selectedBuildingId),
      gateCode: form.gateCode.trim(),
      gateType: form.gateType,
    };
    try {
      await gateApi.update(editingId, payload);
      setGateModal(null);
      toast.success("Đã cập nhật cổng");
      await loadAll();
    } catch (error) {
      console.error("Failed to save gate", error);
      toast.error(error.response?.data?.message || "Lưu cổng thất bại");
    }
  }

  // ── Zone CRUD ──
  function openZoneModal(item = null) {
    setZoneModal({
      editingId: item?.id ?? null,
      errors: {},
      form: {
        vehicleTypeId: item?.vehicleType?.vehicleTypeId ?? item?.vehicleType?.id ?? "",
        zoneName: item?.name || "",
        description: item?.description || "",
      },
    });
  }

  async function submitZoneModal(event) {
    event.preventDefault();
    const { editingId, form } = zoneModal;
    const errors = {};
    if (!form.vehicleTypeId) errors.vehicleTypeId = "Loại xe là bắt buộc";
    if (!form.zoneName.trim()) errors.zoneName = "Tên zone là bắt buộc";
    if (Object.keys(errors).length > 0) {
      setZoneModal((m) => ({ ...m, errors }));
      return;
    }
    const payload = {
      floorId: Number(resolvedFloorId),
      vehicleTypeId: Number(form.vehicleTypeId),
      name: form.zoneName.trim(),
      description: form.description || null,
    };
    try {
      await zoneApi.update(editingId, payload);
      setZoneModal(null);
      toast.success("Đã cập nhật zone");
      await loadAll();
    } catch (error) {
      console.error("Failed to save zone", error);
      toast.error(error.response?.data?.message || "Lưu zone thất bại");
    }
  }

  // ── Slot CRUD ──
  function openSlotModal(item = null) {
    setSlotModal({
      editingId: item?.id ?? null,
      errors: {},
      form: {
        slotCode: item?.slotCode || "",
        status: item?.status || "AVAILABLE",
      },
    });
  }

  async function submitSlotModal(event) {
    event.preventDefault();
    const { editingId, form } = slotModal;
    if (!form.slotCode.trim()) {
      setSlotModal((m) => ({ ...m, errors: { slotCode: "Mã slot là bắt buộc" } }));
      return;
    }
    const slotSize = selectedZone?.vehicleType?.slotSize;
    if (!slotSize) {
      toast.error("Không xác định được kích cỡ slot từ zone đang chọn");
      return;
    }
    const payload = {
      zoneId: Number(selectedZoneId),
      slotCode: form.slotCode.trim(),
      slotSize,
      status: form.status,
    };
    try {
      await parkingSlotApi.update(editingId, payload);
      setSlotModal(null);
      toast.success("Đã cập nhật slot");
      await loadAll();
    } catch (error) {
      console.error("Failed to save slot", error);
      toast.error(error.response?.data?.message || "Lưu slot thất bại");
    }
  }

  return (
    <div className="space-y-5">
      <ManagerPageHeader
        title="Cấu trúc bãi xe"
        description="Quản lý Tòa nhà → Tầng → Zone → Slot và Cổng ra vào trong một nơi duy nhất"
        action={
          !selectedBuildingId && !isManager ? (
            <ManagerPrimaryButton type="button" onClick={() => openBuildingModal()} className="flex items-center gap-2">
              <Plus size={14} /> Thêm tòa nhà
            </ManagerPrimaryButton>
          ) : null
        }
      />

      {/* Breadcrumb */}
      {selectedBuildingId && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <button type="button" onClick={backToBuildings} className="text-muted-foreground hover:text-foreground transition-colors">
            Tất cả tòa nhà
          </button>
          <ChevronRight size={14} className="text-muted-foreground" />
          <button
            type="button"
            onClick={backToFloor}
            className={selectedZoneId ? "text-muted-foreground hover:text-foreground transition-colors" : "font-semibold text-foreground"}
          >
            {selectedBuilding?.name}
            {selectedFloor ? ` — ${selectedFloor.label}` : ""}
          </button>
          {selectedZone && (
            <>
              <ChevronRight size={14} className="text-muted-foreground" />
              <span className="font-semibold text-foreground">{selectedZone.name}</span>
            </>
          )}
        </div>
      )}

      {/* ══════════ CẤP 0 — DANH SÁCH TÒA NHÀ ══════════ */}
      {!selectedBuildingId ? (
        buildingSummaries.length === 0 ? (
          <ManagerEmptyState title="Chưa có tòa nhà" description="Thêm tòa nhà đầu tiên để bắt đầu cấu hình bãi xe." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {buildingSummaries.map((item) => (
              <div key={item.id} className="rounded-3xl border border-border bg-card p-5 transition-all hover:shadow-md">
                <div
                  className="cursor-pointer"
                  onClick={() => selectBuilding(item.id)}
                >
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <h3 className="text-lg font-semibold text-foreground">{item.name}</h3>
                    <span className={`shrink-0 text-xs font-semibold ${item.occupancy >= 85 ? "text-amber-600 dark:text-amber-300" : "text-emerald-600 dark:text-emerald-300"}`}>
                      {item.occupancy >= 85 ? "Gần đầy" : "Bình thường"}
                    </span>
                  </div>
                  <p className="mb-4 text-sm text-muted-foreground">{item.address}</p>
                  <div className="mb-4 flex items-center gap-5 text-sm">
                    <div>
                      <span className="text-muted-foreground">Tầng </span>
                      <span className="font-semibold text-foreground">{item.floorsCount}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Tổng slot </span>
                      <span className="font-semibold text-foreground">{item.totalSlots}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Còn trống </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-300">{item.available}</span>
                    </div>
                  </div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>Tỷ lệ lấp đầy</span>
                    <span>{item.occupancy}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${item.occupancy}%` }} />
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openBuildingModal(item)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border py-2 text-sm text-muted-foreground transition-colors hover:bg-muted"
                  >
                    <Edit2 size={13} /> Sửa
                  </button>
                  {/* Ngừng/mở lại bãi là quyền của quản trị (trang Bãi xe). */}
                  {!isManager && (
                  <button
                      type="button"
                      onClick={() => deactivateBuilding(item.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-200 py-2 text-sm text-amber-600 transition-colors hover:bg-amber-50"
                    >
                      <Ban size={13} /> Vô hiệu hoá
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          <ManagerStatBar
            items={[
              { label: "Số tầng", value: buildingFloors.length, hint: "Của tòa nhà này", tone: "violet" },
              { label: "Số zone", value: floorZones.length, hint: selectedFloor ? selectedFloor.label : "—", tone: "blue" },
              { label: "Slot còn trống", value: selectedBuilding?.available ?? 0, hint: "Toàn bộ tòa nhà", tone: "emerald" },
              { label: "Tổng slot", value: selectedBuilding?.totalSlots ?? 0, hint: "Toàn bộ tòa nhà", tone: "amber" },
            ]}
          />

          {/* ══════════ TẦNG / CỔNG / ZONE / SLOT — gộp 1 khối ══════════ */}
          <div className="rounded-3xl border border-border bg-card">
          <div className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Tầng</h3>
            </div>
            {buildingFloors.length === 0 ? (
              <ManagerEmptyState title="Chưa có tầng" description="Cấu trúc tầng được cấu hình sẵn theo hệ thống — liên hệ đội kỹ thuật nếu chưa thấy tầng nào." />
            ) : (
              <div className="flex flex-wrap gap-2">
                {buildingFloors.map((floor) => {
                  const isActive = String(resolvedFloorId) === String(floor.id);
                  return (
                    <div
                      key={floor.id}
                      className={`flex items-center gap-1.5 rounded-xl border px-1.5 py-1 transition-all ${
                        isActive ? "border-primary bg-primary/5" : "border-border bg-muted/30"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectFloor(floor.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                          isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {floor.label} — {floor.name}
                      </button>
                      {isActive && (
                        <button type="button" onClick={() => openFloorModal(floor)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                          <Edit2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ══════════ CỔNG (thuộc building, ngang cap voi Tang) ══════════ */}
          <div className="border-t border-border p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Cổng ra vào</h3>
            </div>
            {buildingGates.length === 0 ? (
              <ManagerEmptyState title="Chưa có cổng" description="Cổng ra vào được cấu hình sẵn theo hệ thống — liên hệ đội kỹ thuật nếu chưa thấy cổng nào." />
            ) : (
              <ManagerDataTable columns={["Cổng", "Loại", "Trạng thái", "Thao tác"]}>
                {buildingGates.map((gate) => (
                  <ManagerRow key={gate.id}>
                    <ManagerCell className="font-medium">{gate.gateCode}</ManagerCell>
                    <ManagerCell>
                      <span className={`font-medium ${toneText(gate.gateType === "ENTRY" ? "emerald" : gate.gateType === "EXIT" ? "amber" : "blue")}`}>
                        {GATE_TYPE_LABELS[gate.gateType] || gate.gateType}
                      </span>
                    </ManagerCell>
                    <ManagerCell>
                      <span className={toneText(gate.isActive !== false ? "emerald" : "slate")}>
                        {gate.isActive !== false ? "Đang hoạt động" : "Ngừng hoạt động"}
                      </span>
                    </ManagerCell>
                    <ManagerCell>
                      <ManagerSecondaryButton type="button" onClick={() => openGateModal(gate)}>Sửa</ManagerSecondaryButton>
                    </ManagerCell>
                  </ManagerRow>
                ))}
              </ManagerDataTable>
            )}
          </div>

          {/* ══════════ CẤP 2 — ZONE ══════════ */}
          {resolvedFloorId && (
            <div className="border-t border-border p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Zone — {selectedFloor?.label} {selectedFloor?.name}</h3>
                <div className="flex items-center gap-2">
                  {floorLayout && (
                    <a href={`/map3d/preview?floorId=${resolvedFloorId}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-primary hover:bg-primary/5"
                      title={`Bản vẽ: ${floorLayout.sourceName || "CAD"} · ${floorLayout.slotCount} ô`}>
                      <Box size={13} /> Xem 3D theo bản vẽ
                    </a>
                  )}
                </div>
              </div>
              {floorZones.length === 0 ? (
                <ManagerEmptyState title="Chưa có zone" description="Zone được cấu hình sẵn theo hệ thống — liên hệ đội kỹ thuật nếu chưa thấy zone nào." />
              ) : (
                <ManagerDataTable columns={["Zone", "Loại xe", "Mô tả", "Trạng thái", "Thao tác"]}>
                  {floorZones.map((zone) => {
                    const isActive = String(selectedZoneId) === String(zone.id);
                    return (
                      <ManagerRow key={zone.id} onClick={() => selectZone(zone.id)} active={isActive}>
                        <ManagerCell className="font-medium">{zone.name}</ManagerCell>
                        <ManagerCell className="text-muted-foreground">{zone.vehicleType?.name || "Không xác định"}</ManagerCell>
                        <ManagerCell className="text-muted-foreground">{zone.description || "—"}</ManagerCell>
                        <ManagerCell>
                          <span className={toneText(zone.isActive !== false ? "emerald" : "amber")}>
                            {zone.isActive !== false ? "Đang hoạt động" : "Ngừng hoạt động"}
                          </span>
                        </ManagerCell>
                        <ManagerCell>
                          <ManagerSecondaryButton type="button" onClick={(e) => { e.stopPropagation(); openZoneModal(zone); }}>Sửa</ManagerSecondaryButton>
                        </ManagerCell>
                      </ManagerRow>
                    );
                  })}
                </ManagerDataTable>
              )}
            </div>
          )}

          {/* ══════════ CẤP 3 — SLOT ══════════ */}
          {selectedZone && (
            <div className="border-t border-border p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Slot — {selectedZone.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{selectedZone.vehicleType?.name} · slot size {selectedZone.vehicleType?.slotSize}</p>
                </div>
              </div>

              <div className="mb-4">
                <ManagerStatBar
                  items={[
                    { label: "Còn trống", value: zoneSlotCounts.available, tone: "emerald" },
                    { label: "Đang có xe", value: zoneSlotCounts.occupied, tone: "rose" },
                    { label: "Đã đặt trước", value: zoneSlotCounts.reserved, tone: "amber" },
                  ]}
                />
              </div>

              {zoneSlotCounts.total > 0 && (
                <div className="mb-5 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                  {slots
                    .filter((s) => String(s.zone?.zoneId ?? s.zone?.id) === String(selectedZoneId))
                    .map((s) => ({ ...s, id: s.slotId ?? s.id }))
                    .sort((a, b) => (a.slotCode || "").localeCompare(b.slotCode || ""))
                    .map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        title={`${slot.slotCode} — ${SLOT_STATUS_LABELS[slot.status] || slot.status}`}
                        onClick={() => openSlotModal(slot)}
                        className={`${statusColor(String(slot.status || "").toUpperCase())} rounded-lg py-3 text-[11px] font-bold text-white transition hover:scale-105`}
                      >
                        {(slot.slotCode || "").split("-").pop()}
                      </button>
                    ))}
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={filterSlotSearch}
                    onChange={(e) => { setFilterSlotSearch(e.target.value); setSlotPage(1); }}
                    placeholder="Tìm mã slot..."
                    className="w-full rounded-xl border border-border bg-muted py-2 pl-8 pr-3 text-xs outline-none focus:border-primary"
                  />
                </div>
                <Dropdown
                  value={filterSlotStatus}
                  onChange={(e) => { setFilterSlotStatus(e.target.value); setSlotPage(1); }}
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="available">Còn trống</option>
                  <option value="occupied">Đang có xe</option>
                  <option value="reserved">Đã đặt trước</option>
                </Dropdown>
                <span className="ml-auto text-xs text-muted-foreground">{zoneSlots.length} slot</span>
              </div>

              <div className="space-y-2" ref={slotListRef}>
                {pagedZoneSlots.length === 0 ? (
                  <ManagerEmptyState title="Không có slot" description="Slot được cấu hình sẵn theo hệ thống — liên hệ đội kỹ thuật nếu chưa thấy slot nào." />
                ) : (
                  pagedZoneSlots.map((slot) => (
                    <div key={slot.id} className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">{slot.slotCode}</p>
                        <p className="text-xs text-muted-foreground">{SLOT_SIZE_LABELS[slot.slotSize] || slot.slotSize}</p>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          slot.status === "AVAILABLE"
                            ? "text-emerald-600 dark:text-emerald-300"
                            : slot.status === "OCCUPIED"
                              ? "text-rose-600 dark:text-rose-300"
                              : slot.status === "RESERVED"
                                ? "text-amber-600 dark:text-amber-300"
                                : "text-muted-foreground"
                        }`}
                      >
                        {SLOT_STATUS_LABELS[slot.status] || slot.status}
                      </span>
                      <button type="button" onClick={() => openSlotModal(slot)} className="rounded-xl border border-border p-2 text-muted-foreground transition-colors hover:bg-muted">
                        <Edit2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {totalSlotPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-4">
                  <button onClick={() => handleSlotPage(Math.max(1, slotPage - 1))} disabled={slotPage === 1}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed">
                    ← Trước
                  </button>
                  {Array.from({ length: totalSlotPages }, (_, i) => i + 1).map((p) => (
                    <button key={p} onClick={() => handleSlotPage(p)}
                      className={`size-8 rounded-lg text-xs font-bold transition ${p === slotPage ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                      {p}
                    </button>
                  ))}
                  <button onClick={() => handleSlotPage(Math.min(totalSlotPages, slotPage + 1))} disabled={slotPage === totalSlotPages}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed">
                    Sau →
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </>
      )}

      {/* ══════════ MODAL: BUILDING ══════════ */}
      {buildingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-foreground">{buildingModal.editingId ? "Cập nhật tòa nhà" : "Thêm tòa nhà"}</h3>
              <button type="button" onClick={() => setBuildingModal(null)} className="rounded-xl p-2 text-muted-foreground hover:bg-muted">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={submitBuildingModal} className="space-y-4">
              <ManagerField label="Tên tòa nhà" error={buildingModal.errors?.name}>
                <ManagerInput required value={buildingModal.form.name}
                  onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, name: e.target.value }, errors: { ...m.errors, name: undefined } }))}
                  placeholder="Bãi xe Quận 1" />
              </ManagerField>
              <ManagerField label="Địa chỉ" error={buildingModal.errors?.address}>
                <ManagerInput required value={buildingModal.form.address}
                  onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, address: e.target.value }, errors: { ...m.errors, address: undefined } }))}
                  placeholder="123 Đường ABC, Quận 1, TP.HCM" />
              </ManagerField>
              <div className="grid gap-4 md:grid-cols-2">
                <ManagerField label="Điện thoại">
                  <ManagerInput value={buildingModal.form.phone}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, phone: e.target.value } }))} placeholder="090..." />
                </ManagerField>
                <ManagerField label="Email">
                  <ManagerInput type="email" value={buildingModal.form.email}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, email: e.target.value } }))} placeholder="ops@building.com" />
                </ManagerField>
              </div>
              <ManagerField label="Mô tả">
                <ManagerInput value={buildingModal.form.description}
                  onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, description: e.target.value } }))} placeholder="Ghi chú ngắn" />
              </ManagerField>
              <div className="grid gap-4 md:grid-cols-2">
                <ManagerField label="Giờ mở cửa">
                  <input type="time" value={buildingModal.form.openTime}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, openTime: e.target.value } }))}
                    className="w-full rounded-2xl border border-border bg-muted px-3 py-2.5 text-sm outline-none focus:border-primary" />
                </ManagerField>
                <ManagerField label="Giờ đóng cửa">
                  <input type="time" value={buildingModal.form.closeTime}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, closeTime: e.target.value } }))}
                    className="w-full rounded-2xl border border-border bg-muted px-3 py-2.5 text-sm outline-none focus:border-primary" />
                </ManagerField>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <ManagerField label="Vĩ độ (tuỳ chọn)">
                  <input type="number" step="any" value={buildingModal.form.latitude}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, latitude: e.target.value } }))}
                    placeholder="VD: 10.7769" className="w-full rounded-2xl border border-border bg-muted px-3 py-2.5 text-sm outline-none focus:border-primary" />
                </ManagerField>
                <ManagerField label="Kinh độ (tuỳ chọn)">
                  <input type="number" step="any" value={buildingModal.form.longitude}
                    onChange={(e) => setBuildingModal((m) => ({ ...m, form: { ...m.form, longitude: e.target.value } }))}
                    placeholder="VD: 106.7009" className="w-full rounded-2xl border border-border bg-muted px-3 py-2.5 text-sm outline-none focus:border-primary" />
                </ManagerField>
              </div>
              <div className="flex gap-3 pt-2">
                <ManagerSecondaryButton type="button" className="flex-1" onClick={() => setBuildingModal(null)}>Hủy</ManagerSecondaryButton>
                <ManagerPrimaryButton type="submit" className="flex-1">{buildingModal.editingId ? "Lưu thay đổi" : "Tạo tòa nhà"}</ManagerPrimaryButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════ MODAL: FLOOR ══════════ */}
      {floorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-foreground">Cập nhật tầng</h3>
                <p className="mt-1 text-sm text-muted-foreground">Thuộc tòa nhà: {selectedBuilding?.name}</p>
              </div>
              <button type="button" onClick={() => setFloorModal(null)} className="rounded-full p-2 text-muted-foreground hover:bg-muted">
                <X size={18} />
              </button>
            </div>
            <ManagerForm onSubmit={submitFloorModal}>
              <div className="grid gap-4 md:grid-cols-2">
                <ManagerField label="Số tầng" error={floorModal.errors?.floorNumber}>
                  <ManagerInput type="number" value={floorModal.form.floorNumber}
                    onChange={(e) => setFloorModal((m) => ({ ...m, form: { ...m.form, floorNumber: e.target.value }, errors: { ...m.errors, floorNumber: undefined } }))} placeholder="1" />
                </ManagerField>
                <ManagerField label="Sức chứa">
                  <ManagerInput type="number" value={floorModal.form.capacity}
                    onChange={(e) => setFloorModal((m) => ({ ...m, form: { ...m.form, capacity: e.target.value } }))} placeholder="50" />
                </ManagerField>
              </div>
              <ManagerField label="Tên tầng" error={floorModal.errors?.floorName}>
                <ManagerInput value={floorModal.form.floorName}
                  onChange={(e) => setFloorModal((m) => ({ ...m, form: { ...m.form, floorName: e.target.value }, errors: { ...m.errors, floorName: undefined } }))} placeholder="Tầng trệt" />
              </ManagerField>
              <div className="flex gap-3">
                <ManagerPrimaryButton type="submit" className="flex-1">Lưu thay đổi</ManagerPrimaryButton>
                <ManagerSecondaryButton type="button" className="flex-1" onClick={() => setFloorModal(null)}>Hủy</ManagerSecondaryButton>
              </div>
            </ManagerForm>
          </div>
        </div>
      )}

      {/* ══════════ MODAL: GATE ══════════ */}
      {gateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-foreground">Cập nhật cổng</h3>
                <p className="mt-1 text-sm text-muted-foreground">Thuộc tòa nhà: {selectedBuilding?.name}</p>
              </div>
              <button type="button" onClick={() => setGateModal(null)} className="rounded-full p-2 text-muted-foreground hover:bg-muted">
                <X size={18} />
              </button>
            </div>
            <ManagerForm onSubmit={submitGateModal}>
              <ManagerField label="Mã cổng" error={gateModal.errors?.gateCode}>
                <ManagerInput value={gateModal.form.gateCode}
                  onChange={(e) => setGateModal((m) => ({ ...m, form: { ...m.form, gateCode: e.target.value }, errors: { ...m.errors, gateCode: undefined } }))} placeholder="GATE-IN-01" />
              </ManagerField>
              <ManagerField label="Loại cổng">
                <ManagerSelect value={gateModal.form.gateType}
                  onChange={(e) => setGateModal((m) => ({ ...m, form: { ...m.form, gateType: e.target.value } }))}>
                  <option value="ENTRY">Cổng vào</option>
                  <option value="EXIT">Cổng ra</option>
                  <option value="BOTH">Cả hai</option>
                </ManagerSelect>
              </ManagerField>
              <div className="flex gap-3">
                <ManagerPrimaryButton type="submit" className="flex-1">Lưu thay đổi</ManagerPrimaryButton>
                <ManagerSecondaryButton type="button" className="flex-1" onClick={() => setGateModal(null)}>Hủy</ManagerSecondaryButton>
              </div>
            </ManagerForm>
          </div>
        </div>
      )}

      {/* ══════════ MODAL: ZONE ══════════ */}
      {zoneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-foreground">Cập nhật zone</h3>
                <p className="mt-1 text-sm text-muted-foreground">Thuộc tầng: {selectedFloor?.label} — {selectedFloor?.name}</p>
              </div>
              <button type="button" onClick={() => setZoneModal(null)} className="rounded-full p-2 text-muted-foreground hover:bg-muted">
                <X size={18} />
              </button>
            </div>
            <ManagerForm onSubmit={submitZoneModal}>
              <ManagerField label="Loại xe" error={zoneModal.errors?.vehicleTypeId}>
                <ManagerSelect value={zoneModal.form.vehicleTypeId}
                  onChange={(e) => setZoneModal((m) => ({ ...m, form: { ...m.form, vehicleTypeId: e.target.value }, errors: { ...m.errors, vehicleTypeId: undefined } }))}>
                  <option value="">Chọn loại xe</option>
                  {vehicleTypes.map((item) => (
                    <option key={item.vehicleTypeId ?? item.id} value={item.vehicleTypeId ?? item.id}>{item.name}</option>
                  ))}
                </ManagerSelect>
              </ManagerField>
              <ManagerField label="Tên zone" error={zoneModal.errors?.zoneName}>
                <ManagerInput value={zoneModal.form.zoneName}
                  onChange={(e) => setZoneModal((m) => ({ ...m, form: { ...m.form, zoneName: e.target.value }, errors: { ...m.errors, zoneName: undefined } }))} placeholder="Zone A" />
              </ManagerField>
              <ManagerField label="Mô tả">
                <ManagerInput value={zoneModal.form.description}
                  onChange={(e) => setZoneModal((m) => ({ ...m, form: { ...m.form, description: e.target.value } }))} placeholder="Dành cho ô tô con" />
              </ManagerField>
              <div className="flex gap-3">
                <ManagerPrimaryButton type="submit" className="flex-1">Lưu thay đổi</ManagerPrimaryButton>
                <ManagerSecondaryButton type="button" className="flex-1" onClick={() => setZoneModal(null)}>Hủy</ManagerSecondaryButton>
              </div>
            </ManagerForm>
          </div>
        </div>
      )}

      {/* ══════════ MODAL: SLOT ══════════ */}
      {slotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-foreground">Cập nhật slot</h3>
                <p className="mt-1 text-sm text-muted-foreground">Thuộc zone: {selectedZone?.name}</p>
              </div>
              <button type="button" onClick={() => setSlotModal(null)} className="rounded-full p-2 text-muted-foreground hover:bg-muted">
                <X size={18} />
              </button>
            </div>
            <ManagerForm onSubmit={submitSlotModal}>
              <div className="grid gap-4 md:grid-cols-2">
                <ManagerField label="Mã slot" error={slotModal.errors?.slotCode}>
                  <ManagerInput value={slotModal.form.slotCode}
                    onChange={(e) => setSlotModal((m) => ({ ...m, form: { ...m.form, slotCode: e.target.value }, errors: { ...m.errors, slotCode: undefined } }))} placeholder="A01" />
                </ManagerField>
                <ManagerField label="Trạng thái">
                  <ManagerSelect value={slotModal.form.status}
                    onChange={(e) => setSlotModal((m) => ({ ...m, form: { ...m.form, status: e.target.value } }))}>
                    <option value="AVAILABLE">Còn trống</option>
                    <option value="OCCUPIED">Đang có xe</option>
                    <option value="RESERVED">Đã đặt trước</option>
                    <option value="MAINTENANCE">Bảo trì</option>
                  </ManagerSelect>
                </ManagerField>
              </div>
              <ManagerField label="Slot size (tự động theo zone)">
                <ManagerInput value={selectedZone?.vehicleType?.slotSize || ""} readOnly placeholder="Auto từ zone" />
              </ManagerField>
              <div className="flex gap-3">
                <ManagerPrimaryButton type="submit" className="flex-1">Lưu thay đổi</ManagerPrimaryButton>
                <ManagerSecondaryButton type="button" className="flex-1" onClick={() => setSlotModal(null)}>Hủy</ManagerSecondaryButton>
              </div>
            </ManagerForm>
          </div>
        </div>
      )}
    </div>
  );
}
