import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { customerApi as api } from '../../customer/webFlow';
import { errorText } from '../../customer/customerApi';
import { when } from '../../customer/format';
import { REQUEST_STATUS, REQUEST_TYPE } from '../../customer/account';

const REQUEST_HINT = {
  LOST_QR: 'Không mở được hoặc mất mã vào cổng',
  WRONG_FEE: 'Số tiền khác với dự kiến',
  CANNOT_FIND_CAR: 'Cần nhân viên hỗ trợ tìm xe',
  OTHER: 'Mọi vấn đề khác',
};
import { useAccount } from '../useAccountData';
import { Empty, Head, LoadError, Select, Skeleton, Tag } from '../ui';

function NewRequest({ trip, onDone }) {
  const tripLine = trip ? `Ô ${trip.slotCode} · ${trip.licensePlate} · ${when(trip.at)}` : '';
  const [form, setForm] = useState({ requestType: 'OTHER', subject: trip ? `Sự cố chuyến ô ${trip.slotCode}` : '', description: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.createRequest({
        ...form,
        description: tripLine ? `${form.description}\n\n[${tripLine}]` : form.description,
        buildingId: trip?.booking?.buildingId ?? trip?.session?.buildingId ?? undefined,
      });
      setForm({ requestType: 'OTHER', subject: '', description: '' });
      setMsg(['ok', 'Đã gửi. Nhân viên bãi sẽ phản hồi sớm.']);
      onDone();
    } catch (err) { setMsg(['bad', errorText(err, 'Chưa gửi được yêu cầu.')]); }
    setBusy(false);
  };
  return (
    <form className="ac-card" onSubmit={submit}>
      <h2>Gửi yêu cầu hỗ trợ</h2>
      {trip && <div className="ac-note info" style={{ marginBottom: 12 }}>Về chuyến: <b>{tripLine}</b></div>}
      <div className="ac-form two">
        <div className="ac-field">Vấn đề
          <Select aria-label="Vấn đề" value={form.requestType} onChange={(v) => setForm((f) => ({ ...f, requestType: v }))}
            options={Object.entries(REQUEST_TYPE).map(([k, v]) => ({ value: k, label: v, hint: REQUEST_HINT[k] }))} />
        </div>
        <label className="ac-field">Tiêu đề
          <input className="ac-input" required maxLength={200} value={form.subject} onChange={set('subject')} />
        </label>
      </div>
      <label className="ac-field" style={{ marginTop: 14 }}>Mô tả
        <textarea className="ac-input" required value={form.description} onChange={set('description')} placeholder="Chuyện gì đã xảy ra?" />
      </label>
      {msg && <div className={`ac-note ${msg[0]}`} style={{ marginTop: 12 }}>{msg[1]}</div>}
      <button type="submit" className="ac-btn" style={{ marginTop: 14 }} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
    </form>
  );
}

export default function Support() {
  const { requests, trips, loading, errors, reload } = useAccount();
  const [params] = useSearchParams();
  const trip = trips.find((t) => t.key === params.get('trip'));
  const list = [...(requests || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return (
    <>
      <Head eyebrow="Trợ giúp" title="Hỗ trợ" sub="Mất mã QR, tính phí sai, không tìm thấy xe… gửi một yêu cầu, theo dõi ngay tại đây." />
      <NewRequest key={trip?.key || 'none'} trip={trip} onDone={() => reload(['requests'])} />
      <LoadError error={errors.requests} onRetry={() => reload(['requests'])} />
      <section className="ac-card ac-fill">
        <h2>Yêu cầu đã gửi</h2>
        {loading ? <Skeleton rows={2} /> : list.length ? (
          <div className="ac-list">
            {list.map((r) => {
              const [label, tone] = REQUEST_STATUS[r.status] || [r.status, 'muted'];
              return (
                <div key={r.requestId} className="ac-row static no-lead">
                  <span style={{ minWidth: 0 }}>
                    <span className="ac-row-title" style={{ display: 'block' }}>{r.subject}</span>
                    <span className="ac-row-sub" style={{ display: 'block' }}>
                      {[REQUEST_TYPE[r.requestType], when(r.createdAt), r.assignedStaffName && `Phụ trách: ${r.assignedStaffName}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="ac-row-end"><Tag tone={tone}>{label}</Tag></span>
                </div>
              );
            })}
          </div>
        ) : <Empty title="Chưa có yêu cầu nào">Hy vọng mọi chuyến đều suôn sẻ 🙂</Empty>}
      </section>
    </>
  );
}
