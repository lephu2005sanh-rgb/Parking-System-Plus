import { Head } from '../ui';
import NotificationSettings from './NotificationSettings';

// Cài đặt của khách: hiện là cách nhận thông báo (email, lịch hẹn, nhắc trước). Thêm nhóm cài đặt khác vào đây.
export default function Settings() {
  return (
    <>
      <Head eyebrow="Tài khoản" title="Cài đặt" sub="Chọn cách ParkSmart gửi thông báo và lịch hẹn cho bạn." />
      <NotificationSettings />
    </>
  );
}
