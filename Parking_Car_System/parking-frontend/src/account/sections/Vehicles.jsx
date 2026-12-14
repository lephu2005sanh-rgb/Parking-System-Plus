import { useEffect, useState } from 'react';
import { customerApi as api } from '../../customer/webFlow';
import { errorText } from '../../customer/customerApi';
import { useAccount } from '../useAccountData';
import { Empty, Head, LoadError, Select, Skeleton } from '../ui';

const OPEN = new Set(['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'WAITING_PAYMENT', 'ACTIVE']);

function AddVehicle({ onDone }) {
  const [types, setTypes] = useState(null);
  const [form, setForm] = useState({ vehicleTypeId: '', licensePlate: '', brand: '', color: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { api.vehicleTypes().then(setTypes, () => setTypes([])); }, []);
  const typeId = form.vehicleTypeId || (types?.find((t) => t.name === 'CAR') || types?.[0])?.id || '';
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const typeOptions = (types || []).map((t) => ({ value: t.id, label: t.description || t.name }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.addVehicle({ ...form, vehicleTypeId: Number(typeId), licensePlate: form.licensePlate.trim().toUpperCase() });
      setForm({ vehicleTypeId: '', licensePlate: '', brand: '', color: '' });
      onDone();
    } catch (err) { setError(errorText(err, 'Chưa thêm được xe.')); }
    setBusy(false);
  };
  return (
    <form className="ac-card" onSubmit={submit}>
      <h2>Thêm xe</h2>
      <div className="ac-form two">
        <div className="ac-field">Loại xe
          <Select aria-label="Loại xe" value={typeId} options={typeOptions} placeholder={types ? 'Chọn loại xe' : 'Đang tải…'}
            onChange={(v) => setForm((f) => ({ ...f, vehicleTypeId: v }))} />
        </div>
        <label className="ac-field">Biển số
          <input className="ac-input" required minLength={5} style={{ textTransform: 'uppercase' }} placeholder="51K-123.45" value={form.licensePlate} onChange={set('licensePlate')} />
        </label>
        <label className="ac-field">Hãng · mẫu (tuỳ chọn)
          <input className="ac-input" placeholder="Toyota Vios" value={form.brand} onChange={set('brand')} />
        </label>
        <label className="ac-field">Màu (tuỳ chọn)
          <input className="ac-input" placeholder="Trắng" value={form.color} onChange={set('color')} />
        </label>
      </div>
      {error && <div className="ac-note bad" style={{ marginTop: 12 }}>{error}</div>}
      <button type="submit" className="ac-btn" style={{ marginTop: 14 }} disabled={busy || !typeId}>{busy ? 'Đang thêm…' : 'Thêm xe'}</button>
    </form>
  );
}

export default function Vehicles() {
  const { vehicles, trips, loading, errors, reload } = useAccount();
  const [error, setError] = useState(null);
  const inUse = new Set(trips.filter((t) => OPEN.has(t.status)).map((t) => t.licensePlate));
  const remove = async (v) => {
    if (!window.confirm(`Xoá xe ${v.licensePlate} khỏi tài khoản?`)) return;
    setError(null);
    try { await api.removeVehicle(v.id); await reload(['vehicles']); } catch (err) { setError(errorText(err, 'Chưa xoá được xe.')); }
  };
  return (
    <>
      <Head eyebrow="Phương tiện" title="Xe của tôi" sub="Xe dùng để giữ chỗ. Bãi chỉ gợi ý ô vừa với loại xe của bạn." />
      <LoadError error={errors.vehicles} onRetry={() => reload(['vehicles'])} />
      {error && <div className="ac-note bad">{error}</div>}
      <section className="ac-card ac-fill">
        <div className="ac-card-head"><h2>Đã đăng ký</h2><span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>{vehicles?.length || 0} xe</span></div>
        {loading ? <Skeleton rows={2} /> : vehicles?.length ? (
          <div className="ac-list">
            {vehicles.map((v) => (
              <div key={v.id} className="ac-row static">
                <span className="ac-slot" style={{ fontSize: 11 }}>{v.vehicleType?.name === 'MOTORBIKE' ? 'XE MÁY' : 'Ô TÔ'}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="ac-row-title" style={{ display: 'block' }}>{v.licensePlate}</span>
                  <span className="ac-row-sub" style={{ display: 'block' }}>
                    {[v.vehicleType?.description || v.vehicleType?.name, v.brand, v.model, v.color].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="ac-row-end">
                  {inUse.has(v.licensePlate)
                    ? <span style={{ fontSize: 12, color: 'var(--ink2)', fontWeight: 600 }}>Đang có chuyến</span>
                    : <button type="button" className="ac-btn danger sm" onClick={() => remove(v)}>Xoá</button>}
                </span>
              </div>
            ))}
          </div>
        ) : <Empty title="Chưa có xe nào">Thêm xe bên dưới để giữ chỗ nhanh hơn.</Empty>}
      </section>
      <AddVehicle onDone={() => reload(['vehicles'])} />
    </>
  );
}
