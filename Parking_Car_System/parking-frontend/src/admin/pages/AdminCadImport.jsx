// Admin thêm bãi từ bản vẽ CAD (.dxf): chọn / tạo tầng → đọc file ngay trên trình duyệt → xem trước mặt bằng,
// đối chiếu QCVN 13:2018 (điều 2.2.1.25) → tạo khu + ô trong DB và lưu hình để dựng 3D (POST /floors/{id}/layout).
import { useEffect, useMemo, useState } from "react";
import { Box, FileUp } from "lucide-react";
import axiosClient from "../../api/axiosClient";
import { floorApi, floorLayoutApi } from "../../api/manager/floorApi";
import { vehicleTypeApi } from "../../api/manager/vehicleTypeApi";
import { lotFromDxf } from "../../map3d/generator/dxf";
import { slotCorners } from "../../map3d/generator/lotGenerator";
import { checkStandards } from "../../map3d/generator/standards";
import { buildLayoutImport, sampleDxf } from "../../map3d/generator/cadImport";
import { useToast } from "../../ui/components/Toast";
import { Alert, Badge, Drawer, Field, Select } from "../AdminUi";
import { apiError, unwrap } from "../adminKit";

const NEW_FLOOR = "new";
const CHECK = {
  ok: { icon: "✓", color: "#15803d" },
  error: { icon: "✕", color: "#b91c1c" },
  advice: { icon: "!", color: "#b45309" },
};

function PlanPreview({ lot }) {
  const { length, depth } = lot.size;
  const pad = 2;
  // trục y bản vẽ hướng lên → lật cho SVG
  const pts = (arr) => arr.map(([x, y]) => `${x},${depth - y}`).join(" ");
  return (
    <svg viewBox={`${-pad} ${-pad} ${length + pad * 2} ${depth + pad * 2}`}
      style={{ width: "100%", height: 200, background: "#f8fafc", border: "1px solid var(--ad-line)", borderRadius: 12 }}>
      <polygon points={pts(lot.outline)} fill="#E2E8F0" stroke="#475569" strokeWidth={0.3} />
      {lot.slots.map((s) => (
        <polygon key={s.code} points={pts(slotCorners(s))} fill={s.accessible ? "#BFDBFE" : "#fff"}
          stroke={s.accessible ? "#1D4ED8" : "#64748B"} strokeWidth={0.15} />
      ))}
      {lot.gates.map((g) => (
        <circle key={`${g.kind}${g.x}`} cx={g.x} cy={depth - g.y} r={1.2} fill={g.kind === "in" ? "#16A34A" : "#DC2626"} />
      ))}
    </svg>
  );
}

export function CadImportDrawer({ building, onClose, onDone }) {
  const toast = useToast();
  const [floors, setFloors] = useState(null); // [{ id, floorNumber, name, layout }]
  const [vehicleTypes, setVehicleTypes] = useState([]);
  const [usedCodes, setUsedCodes] = useState(new Set());
  const [floorPick, setFloorPick] = useState("");
  const [newFloor, setNewFloor] = useState({ number: "1", name: "Tầng 1" });
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [file, setFile] = useState(null); // { name, text }
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([
      floorApi.getByBuilding(building.id),
      vehicleTypeApi.getAll(),
      axiosClient.get(`/buildings/${building.id}/slots`).catch(() => ({ data: { data: [] } })),
    ])
      .then(async ([fRes, vRes, sRes]) => {
        const list = (unwrap(fRes.data, [])).map((f) => ({ id: f.floorId ?? f.id, floorNumber: f.floorNumber, name: f.name }));
        const withLayout = await Promise.all(list.map((f) => floorLayoutApi.get(f.id)
          .then((r) => ({ ...f, layout: unwrap(r.data, null) }))
          .catch(() => ({ ...f, layout: null }))));
        if (!alive) return;
        withLayout.sort((a, b) => a.floorNumber - b.floorNumber);
        const types = unwrap(vRes.data, []);
        const car = types.find((t) => /car|ô tô|oto/i.test(t.name)) ?? types[0];
        const next = withLayout.length ? Math.max(...withLayout.map((f) => f.floorNumber)) + 1 : 1;
        setFloors(withLayout);
        setVehicleTypes(types);
        setVehicleTypeId(car ? String(car.vehicleTypeId ?? car.id) : "");
        setUsedCodes(new Set((sRes.data?.data || []).map((s) => s.code)));
        setFloorPick(withLayout.find((f) => !f.layout)?.id?.toString() ?? NEW_FLOOR);
        setNewFloor({ number: String(next), name: `Tầng ${next}` });
      })
      .catch((err) => alive && setLoadError(apiError(err, "Không tải được tầng của bãi")));
    return () => { alive = false; };
  }, [building.id]);

  const isNew = floorPick === NEW_FLOOR;
  const floor = floors?.find((f) => String(f.id) === floorPick);
  const floorNumber = isNew ? Number(newFloor.number) : floor?.floorNumber;

  const parsed = useMemo(() => {
    if (!file) return null;
    try {
      return lotFromDxf(file.text);
    } catch (err) {
      return { error: err.message };
    }
  }, [file]);

  const plan = useMemo(() => (parsed?.lot && Number.isInteger(floorNumber)
    ? buildLayoutImport(parsed.lot, { floorNumber, vehicleTypeId, sourceName: file.name, existingCodes: usedCodes })
    : null), [parsed, floorNumber, vehicleTypeId, file, usedCodes]);

  const checks = parsed?.lot ? checkStandards({}, parsed.lot.slots) : [];
  const floorTaken = isNew && floors?.some((f) => f.floorNumber === floorNumber);
  const blocked = !plan || !vehicleTypeId || plan.conflicts.length > 0 || plan.tooLong.length > 0
    || floorTaken || (isNew && !newFloor.name.trim());

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (f) setFile({ name: f.name, text: await f.text() });
  }

  async function submit() {
    if (blocked) return;
    setSaving(true);
    try {
      let floorId = floor?.id;
      if (isNew) {
        const res = await floorApi.create({
          buildingId: building.id, floorNumber, name: newFloor.name.trim(), capacity: 0,
        });
        const created = unwrap(res.data, {});
        floorId = created.floorId ?? created.id;
      }
      await floorLayoutApi.import(floorId, plan.payload);
      toast.success(`Đã tạo ${plan.zones.length} khu, ${plan.payload.layout.slots.length} ô cho ${building.name}`);
      onDone(floorId);
    } catch (err) {
      toast.error(apiError(err, "Nhập bản vẽ thất bại"));
    } finally {
      setSaving(false);
    }
  }

  const total = plan?.payload.layout.slots.length ?? 0;

  return (
    <Drawer
      open
      title="Nhập bản vẽ CAD"
      subtitle={building.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>Huỷ</button>
          <button type="button" className="ad-btn primary" onClick={submit} disabled={blocked || saving}>
            {saving ? "Đang tạo…" : plan ? `Tạo ${plan.zones.length} khu, ${total} ô` : "Tạo khu và ô"}
          </button>
        </>
      }
    >
      {loadError && <Alert>{loadError}</Alert>}

      <Field label="Tầng">
        <Select value={floorPick} onChange={(e) => setFloorPick(e.target.value)} aria-label="Chọn tầng" disabled={!floors}>
          {(floors || []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} (số {f.floorNumber}){f.layout ? " · đã có bản vẽ" : ""}
            </option>
          ))}
          <option value={NEW_FLOOR}>+ Tạo tầng mới</option>
        </Select>
      </Field>
      {isNew && (
        <div style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: 10 }}>
          <Field label="Số tầng" error={floorTaken ? "Đã có" : undefined}>
            <input className="ad-input" type="number" value={newFloor.number}
              onChange={(e) => setNewFloor((f) => ({ ...f, number: e.target.value }))} />
          </Field>
          <Field label="Tên tầng">
            <input className="ad-input" value={newFloor.name} maxLength={50}
              onChange={(e) => setNewFloor((f) => ({ ...f, name: e.target.value }))} />
          </Field>
        </div>
      )}
      {floor?.layout && (
        <Alert tone="info">
          Tầng này đã có bản vẽ ({floor.layout.sourceName || "CAD"}, {floor.layout.slotCount} ô).{" "}
          <a href={`/map3d/preview?floorId=${floor.id}`} target="_blank" rel="noreferrer">Xem 3D</a>.
          Nhập thêm sẽ tạo khu mới và thay hình 3D bằng bản vẽ mới.
        </Alert>
      )}

      <div>
        <label className="ad-btn" style={{ position: "relative", width: "100%", justifyContent: "center", borderStyle: "dashed" }}>
          <FileUp size={16} /> {file ? file.name : "Chọn file .dxf…"}
          <input type="file" accept=".dxf" onChange={onFile}
            style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }} />
        </label>
        <button type="button" className="ad-btn ghost sm" style={{ marginTop: 6 }}
          onClick={() => setFile({ name: "ban-ve-mau.dxf", text: sampleDxf() })}>
          Chưa có file? Dùng bản vẽ mẫu
        </button>
        <p className="ad-muted" style={{ fontSize: 12, lineHeight: 1.5, margin: "6px 0 0" }}>
          Ranh giới bãi và mỗi ô là một polyline khép kín; mã ô là TEXT nằm trong ô; lớp KHU-A, KHU-B… để chia khu;
          chữ VAO / RA ngoài ô là cổng. File .dwg: mở AutoCAD → Save As → DXF.
        </p>
      </div>

      <Field label="Loại xe cho các khu mới">
        <Select value={vehicleTypeId} onChange={(e) => setVehicleTypeId(e.target.value)} aria-label="Loại xe">
          <option value="">Chọn loại xe</option>
          {vehicleTypes.map((v) => (
            <option key={v.vehicleTypeId ?? v.id} value={v.vehicleTypeId ?? v.id}>{v.name}</option>
          ))}
        </Select>
      </Field>

      {parsed?.error && <Alert>Không đọc được bản vẽ: {parsed.error}</Alert>}
      {parsed?.lot && (
        <section className="ad-section">
          <h4>Xem trước</h4>
          <PlanPreview lot={parsed.lot} />
          <p className="ad-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
            Đơn vị {parsed.report.unit} · {Math.round(parsed.lot.size.length)} × {Math.round(parsed.lot.size.depth)} m ·{" "}
            {parsed.report.stalls} ô · {parsed.report.gates} cổng
            {parsed.report.skipped > 1 ? ` · bỏ qua ${parsed.report.skipped - 1} hình không phải ô` : ""}
          </p>
        </section>
      )}

      {plan && (
        <section className="ad-section">
          <h4>Sẽ tạo</h4>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {plan.zones.map((z) => <Badge key={z.name}>Khu {z.name} · {z.count} ô</Badge>)}
          </div>
          <p className="ad-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
            Mã ô: {plan.payload.zones[0]?.slotCodes.slice(0, 3).join(", ")}…
          </p>
          {plan.conflicts.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <Alert>Bãi đã có ô {plan.conflicts.slice(0, 5).join(", ")}{plan.conflicts.length > 5 ? "…" : ""}. Chọn tầng khác hoặc sửa mã trong bản vẽ.</Alert>
            </div>
          )}
          {plan.tooLong.length > 0 && (
            <div style={{ marginTop: 8 }}><Alert>Mã ô dài quá 20 ký tự: {plan.tooLong.slice(0, 3).join(", ")}</Alert></div>
          )}
        </section>
      )}

      {checks.length > 0 && (
        <section className="ad-section">
          <h4>Đối chiếu QCVN 13:2018/BXD</h4>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: 13, lineHeight: 1.6 }}>
            {checks.map((c) => (
              <li key={c.text} style={{ color: CHECK[c.level].color }}>{CHECK[c.level].icon} {c.text}</li>
            ))}
          </ul>
          <p className="ad-muted" style={{ fontSize: 11, margin: "4px 0 0" }}>
            Chỉ điều 2.2.1.25 (kích thước ô) đã đối chiếu văn bản. Cảnh báo không chặn việc nhập.
          </p>
        </section>
      )}
    </Drawer>
  );
}

/** Nút "Xem 3D" khi đã nhập xong. */
export function View3dLink({ floorId }) {
  return (
    <a className="ad-btn sm" href={`/map3d/preview?floorId=${floorId}`} target="_blank" rel="noreferrer">
      <Box size={14} /> Xem 3D
    </a>
  );
}
