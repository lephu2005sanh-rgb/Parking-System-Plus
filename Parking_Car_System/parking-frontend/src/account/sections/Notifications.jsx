import { customerApi as api } from '../../customer/webFlow';
import { when } from '../../customer/format';
import { useAccount } from '../useAccountData';
import { Empty, Head, LoadError, Skeleton } from '../ui';
import { Link } from 'react-router-dom';

export default function Notifications() {
  const { notifications, loading, errors, reload, setData } = useAccount();
  const list = [...(notifications || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const unread = list.filter((n) => !n.isRead).length;
  const markLocal = (pred) => setData((d) => ({ ...d, notifications: (d.notifications || []).map((n) => (pred(n) ? { ...n, isRead: true } : n)) }));
  const read = (n) => {
    if (n.isRead) return;
    markLocal((x) => x.notificationId === n.notificationId);
    api.readNotification(n.notificationId).catch(() => reload(['notifications']));
  };
  const readAll = () => {
    markLocal(() => true);
    api.readAllNotifications(localStorage.getItem('userId')).catch(() => reload(['notifications']));
  };
  return (
    <>
      <Head eyebrow="Hộp thư" title="Thông báo" sub={unread ? `${unread} thông báo chưa đọc` : 'Bạn đã xem hết thông báo.'}>
        {unread > 0 && <button type="button" className="ac-btn ghost sm" onClick={readAll}>Đánh dấu đã đọc tất cả</button>}
        <Link className="ac-btn ghost sm" to="/account/settings">Cài đặt thông báo</Link>
      </Head>
      <LoadError error={errors.notifications} onRetry={() => reload(['notifications'])} />
      <section className="ac-card ac-fill">
        {loading ? <Skeleton rows={3} /> : list.length ? (
          <div className="ac-list">
            {list.map((n) => (
              <button key={n.notificationId} type="button" className="ac-row dot" onClick={() => read(n)}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: n.isRead ? 'transparent' : '#F97316' }} />
                <span style={{ minWidth: 0 }}>
                  <span className="ac-row-title" style={{ display: 'block', fontWeight: n.isRead ? 600 : 800 }}>{n.title}</span>
                  <span className="ac-row-sub" style={{ display: 'block', whiteSpace: 'normal' }}>{n.body}</span>
                </span>
                <span className="ac-row-end" style={{ fontSize: 12, color: 'var(--ink2)', fontWeight: 600 }}>{when(n.createdAt)}</span>
              </button>
            ))}
          </div>
        ) : <Empty title="Chưa có thông báo">Nhắc giờ, xác nhận thanh toán… sẽ hiện ở đây.</Empty>}
      </section>
    </>
  );
}
