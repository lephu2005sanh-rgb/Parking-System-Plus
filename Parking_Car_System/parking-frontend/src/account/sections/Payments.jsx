import { useNavigate } from 'react-router-dom';
import { money, when } from '../../customer/format';
import { PAY_METHOD, PAY_STATUS, PAY_TYPE } from '../../customer/account';
import { useAccount } from '../useAccountData';
import { Empty, Head, LoadError, Skeleton, Tag } from '../ui';

export default function Payments() {
  const { payments, trips, loading, errors, reload } = useAccount();
  const navigate = useNavigate();
  const list = [...(payments || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const paid = list.filter((p) => p.paymentStatus === 'PAID');
  const total = paid.reduce((s, p) => s + Number(p.totalAmount || 0), 0);
  const tripOf = (p) => trips.find((t) => t.payments.includes(p));
  return (
    <>
      <Head eyebrow="Chi tiêu" title="Thanh toán" sub="Mọi khoản tiền giữ chỗ và phí gửi xe, kèm trạng thái." />
      <LoadError error={errors.payments} onRetry={() => reload(['payments'])} />
      <div className="ac-grid">
        <div className="ac-card ac-stat"><span>Tổng đã thanh toán</span><b>{loading ? '…' : money(total)}</b></div>
        <div className="ac-card ac-stat"><span>Số giao dịch thành công</span><b>{loading ? '…' : paid.length}</b></div>
      </div>
      <section className="ac-card ac-fill">
        <div className="ac-card-head"><h2>Giao dịch</h2><span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>{list.length} giao dịch</span></div>
        {loading ? <Skeleton rows={4} /> : list.length ? (
          <div className="ac-list">
            {list.map((p) => {
              const [label, tone] = PAY_STATUS[p.paymentStatus] || [p.paymentStatus, 'muted'];
              const t = tripOf(p);
              return (
                <button key={p.paymentId} type="button" className="ac-row" disabled={!t} onClick={() => t && navigate(`/account/trips?id=${t.key}`)}>
                  <span className="ac-slot">{t?.slotCode || '—'}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="ac-row-title" style={{ display: 'block' }}>{PAY_TYPE[p.paymentType] || 'Thanh toán'}</span>
                    <span className="ac-row-sub" style={{ display: 'block' }}>
                      {[PAY_METHOD[p.paymentMethod], when(p.paidAt || p.createdAt), p.transactionRef && `Mã GD ${p.transactionRef}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="ac-row-end">{money(p.totalAmount)}<Tag tone={tone}>{label}</Tag></span>
                </button>
              );
            })}
          </div>
        ) : <Empty title="Chưa có giao dịch">Khoản thanh toán đầu tiên sẽ hiện ở đây.</Empty>}
      </section>
    </>
  );
}
