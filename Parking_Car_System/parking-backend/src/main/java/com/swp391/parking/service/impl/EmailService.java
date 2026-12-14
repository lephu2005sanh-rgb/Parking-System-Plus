package com.swp391.parking.service.impl;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.ParkingSession;
import com.swp391.parking.entity.Payment;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.NotificationSetting;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.service.NotificationSettingService;
import com.swp391.parking.util.BookingCalendarUtil;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import jakarta.activation.DataHandler;
import jakarta.mail.Message;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import jakarta.mail.util.ByteArrayDataSource;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.util.HtmlUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {
    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final DecimalFormat MONEY_FORMAT = new DecimalFormat("#,##0.##");
    private static final String QR_CID = "booking-qr";
    private static final int QR_SIZE = 480;

    private final JavaMailSender mailSender;
    private final NotificationSettingService notificationSettings;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    /** Dev (docker-compose): chưa có SMTP thì không chặn đăng ký, trả OTP trong phản hồi để test. Không bật ở production. */
    @Value("${app.dev.expose-otp:false}")
    private boolean exposeOtp;

    /** true = không gửi được mail thật và đang cho phép trả OTP ra (chỉ dev). */
    public boolean isDevOtpMode() {
        return exposeOtp && !StringUtils.hasText(mailUsername);
    }

    @Value("${app.frontend-base-url:http://localhost:5173}")
    private String frontendBaseUrl;

    public void sendPasswordResetOtp(String to, String username, String otp) {
        if (!StringUtils.hasText(mailUsername)) {
            log.warn("Email not configured. Password reset OTP for {} ({}) is {}", username, to, otp);
            throw new AppException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Chưa cấu hình email SMTP nên không gửi được OTP đặt lại mật khẩu");
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(mailUsername);
            message.setTo(to);
            message.setSubject("ParkSmart - Đặt lại mật khẩu");
            message.setText("""
                    Xin chào %s,

                    Mã OTP để đặt lại mật khẩu của bạn là: %s

                    Mã này hết hạn sau 10 phút.
                    Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.
                    """.formatted(username, otp));
            mailSender.send(message);
        } catch (Exception ex) {
            log.warn("Failed to send password reset email to {}. OTP is {}", to, otp, ex);
            throw new AppException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Gửi email OTP đặt lại mật khẩu thất bại. Vui lòng kiểm tra SMTP username/password");
        }
    }

    public void sendVerificationOtp(String to, String username, String otp) {
        if (!StringUtils.hasText(mailUsername)) {
            log.warn("Email is not configured. Verification OTP for {} ({}) is {}", username, to, otp);
            if (exposeOtp) return;
            throw new AppException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Chưa cấu hình email SMTP nên không gửi được OTP");
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(mailUsername);
            message.setTo(to);
            message.setSubject("ParkSmart - Xác thực email");
            message.setText("""
                    Xin chào %s,

                    Mã xác thực ParkSmart của bạn là: %s

                    Mã này hết hạn sau 10 phút.
                    """.formatted(username, otp));
            mailSender.send(message);
        } catch (Exception ex) {
            log.warn("Failed to send verification email to {}. OTP is {}", to, otp, ex);
            throw new AppException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Gửi email OTP thất bại. Vui lòng kiểm tra SMTP username/password");
        }
    }

    public void sendBookingQrEmail(User user, Booking booking) {
        sendBookingQrEmail(user, booking, false);
    }

    /**
     * Email QR sau khi khách thanh toán cọc. Lịch theo cài đặt của khách, không bao giờ hỏi "có tham gia không":
     * onGoogleCalendar = lịch đã được ghi thẳng vào Google Calendar (BookingCalendarSync) nên email chỉ báo lại;
     * chưa kết nối mà vẫn bật "Tự thêm vào lịch" thì kèm file .ics (METHOD:PUBLISH, không có lời mời) để mở bằng app lịch.
     */
    public void sendBookingQrEmail(User user, Booking booking, boolean onGoogleCalendar) {
        if (!canSendBusinessEmail(user)) {
            return;
        }
        NotificationSetting prefs = notificationSettings.forUser(user.getUserId());
        if (!prefs.isEmailBooking()) {
            return;
        }

        try {
            String accountUrl = normalizeBaseUrl(frontendBaseUrl) + "/account";
            String bookingsUrl = accountUrl + "/trips";
            BookingCalendarUtil.Event event = prefs.isCalendarInvite() && !onGoogleCalendar
                    ? calendarEvent(booking, bookingsUrl) : null;
            String reminder = prefs.getReminderMinutes() > 0 ? ", nhắc trước " + prefs.getReminderMinutes() + " phút" : "";
            String calendarText = onGoogleCalendar
                    ? "Lịch gửi xe đã được thêm vào Google Calendar của bạn" + reminder + "."
                    : event != null
                    ? "Mở tệp lịch đính kèm để lưu lịch gửi xe" + reminder + ". Kết nối Google Calendar trong Tài khoản để lịch tự thêm sau mỗi lần thanh toán."
                    : "";
            String calendarNote = """
                    <div style="margin-top:14px;font-size:12px;color:#64748b">%s Đổi cách nhận thông báo tại <a href="%s/settings" style="color:#64748b">Tài khoản → Cài đặt</a>.</div>
                    """.formatted(calendarText, accountUrl);
            String qrToken = booking.getQrToken();
            byte[] qrPng = StringUtils.hasText(qrToken) ? qrPng(qrToken) : null;
            String html = """
                    <div style="font-family:Arial,sans-serif;background:#f6f8fb;padding:24px;color:#111827">
                      <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden">
                        <div style="background:#0f172a;padding:24px 28px;color:#ffffff">
                          <div style="font-size:24px;font-weight:700">ParkSmart</div>
                          <div style="margin-top:6px;font-size:14px;color:#cbd5e1">QR vào bãi cho booking của bạn đã sẵn sàng</div>
                        </div>
                        <div style="padding:28px">
                          <p style="margin:0 0 16px">Xin chào <strong>%s</strong>,</p>
                          <p style="margin:0 0 18px">Bạn đã thanh toán cọc thành công cho booking <strong>#%s</strong>. Vui lòng đưa mã QR này cho nhân viên khi vào bãi.</p>
                          <div style="border:1px solid #dbeafe;background:#f8fbff;border-radius:14px;padding:18px 20px;margin:0 0 20px">
                            <div style="font-size:13px;color:#475569;margin-bottom:10px">Thông tin booking</div>
                            <div style="font-size:14px;line-height:1.8">
                              <div><strong>Biển số:</strong> %s</div>
                              <div><strong>Vị trí:</strong> %s</div>
                              <div><strong>Bắt đầu:</strong> %s</div>
                              <div><strong>Kết thúc:</strong> %s</div>
                              <div><strong>Cọc đã thanh toán:</strong> %s VND</div>
                            </div>
                          </div>
                          %s
                          <div style="margin-top:18px;padding:14px 16px;border-radius:12px;background:#f8fafc;border:1px dashed #cbd5e1">
                            <div style="font-size:12px;color:#64748b;margin-bottom:6px">QR token dự phòng</div>
                            <div style="font-size:12px;word-break:break-all;color:#0f172a">%s</div>
                          </div>
                          <div style="margin-top:22px">
                            <a href="%s" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600;margin:0 10px 10px 0">Xem chuyến đi</a>
                            %s
                          </div>
                        </div>
                      </div>
                    </div>
                    """.formatted(
                    escape(user.getFullName()),
                    booking.getId(),
                    escape(booking.getVehicle() != null ? booking.getVehicle().getLicensePlate() : "-"),
                    escape(booking.getSlot() != null ? booking.getSlot().getSlotCode() : "-"),
                    formatDateTime(booking.getBookingStartTime()),
                    formatDateTime(booking.getBookingEndTime()),
                    formatMoney(booking.getDepositAmount()),
                    renderQrBlock(qrPng != null, "Mã QR vào bãi"),
                    escape(qrToken),
                    bookingsUrl,
                    calendarNote
            );

            String subject = "ParkSmart - QR vào bãi cho booking #" + booking.getId();
            if (event == null) {
                sendHtmlEmail(user.getEmail(), subject, html, qrPng);
            } else {
                String ics = BookingCalendarUtil.toIcs(event, LocalDateTime.now(), prefs.getReminderMinutes());
                sendEmailWithCalendarFile(user.getEmail(), subject, html, qrPng, ics);
            }
        } catch (Exception ex) {
            log.warn("Failed to send booking QR email for booking #{} to {}", booking.getId(), user.getEmail(), ex);
        }
    }

    public void sendParkingReceiptEmail(User user, ParkingSession session, Payment payment) {
        if (!canSendBusinessEmail(user) || !notificationSettings.forUser(user.getUserId()).isEmailReceipt()) {
            return;
        }

        try {
            String paymentsUrl = normalizeBaseUrl(frontendBaseUrl) + "/account/payments";
            String currentSessionUrl = normalizeBaseUrl(frontendBaseUrl) + "/account/trips";
            String html = """
                    <div style="font-family:Arial,sans-serif;background:#f6f8fb;padding:24px;color:#111827">
                      <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden">
                        <div style="background:#052e16;padding:24px 28px;color:#ffffff">
                          <div style="font-size:24px;font-weight:700">ParkSmart</div>
                          <div style="margin-top:6px;font-size:14px;color:#bbf7d0">Biên lai thanh toán phí đỗ xe</div>
                        </div>
                        <div style="padding:28px">
                          <p style="margin:0 0 16px">Xin chào <strong>%s</strong>,</p>
                          <p style="margin:0 0 18px">Hệ thống đã ghi nhận thanh toán thành công cho phiên đỗ xe của bạn.</p>
                          <div style="border:1px solid #dcfce7;background:#f0fdf4;border-radius:14px;padding:18px 20px;margin:0 0 18px">
                            <div style="font-size:13px;color:#166534;margin-bottom:10px">Thông tin giao dịch</div>
                            <div style="font-size:14px;line-height:1.8">
                              <div><strong>Mã payment:</strong> #%s</div>
                              <div><strong>Session:</strong> #%s</div>
                              <div><strong>Biển số:</strong> %s</div>
                              <div><strong>Phương thức:</strong> %s</div>
                              <div><strong>Mã giao dịch:</strong> %s</div>
                              <div><strong>Thời gian thanh toán:</strong> %s</div>
                            </div>
                          </div>
                          <table style="width:100%%;border-collapse:collapse;margin:8px 0 20px;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
                            <tr style="background:#f8fafc">
                              <th style="text-align:left;padding:12px 14px;border-bottom:1px solid #e5e7eb">Hạng mục</th>
                              <th style="text-align:right;padding:12px 14px;border-bottom:1px solid #e5e7eb">Số tiền</th>
                            </tr>
                            <tr>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb">Phí cơ bản</td>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:right">%s VND</td>
                            </tr>
                            <tr>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb">Phí quá giờ</td>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:right">%s VND</td>
                            </tr>
                            <tr>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb">Phụ thu</td>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:right">%s VND</td>
                            </tr>
                            <tr>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb">Giảm giá</td>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:right">-%s VND</td>
                            </tr>
                            <tr>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb">Trừ tiền cọc</td>
                              <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;text-align:right">-%s VND</td>
                            </tr>
                            <tr style="background:#f8fafc;font-weight:700">
                              <td style="padding:13px 14px">Tổng thanh toán</td>
                              <td style="padding:13px 14px;text-align:right">%s VND</td>
                            </tr>
                          </table>
                          <div style="font-size:14px;line-height:1.8;color:#334155">
                            <div><strong>Thời gian vào:</strong> %s</div>
                            <div><strong>Thời gian ra:</strong> %s</div>
                          </div>
                          <div style="margin-top:22px">
                            <a href="%s" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600;margin-right:10px">Xem lịch sử thanh toán</a>
                            <a href="%s" style="display:inline-block;background:#e2e8f0;color:#0f172a;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:600">Xem chuyến đi</a>
                          </div>
                        </div>
                      </div>
                    </div>
                    """.formatted(
                    escape(user.getFullName()),
                    payment.getPaymentId(),
                    session.getId(),
                    escape(session.getVehicle() != null ? session.getVehicle().getLicensePlate() : "-"),
                    escape(payment.getPaymentMethod() != null ? payment.getPaymentMethod().name() : "-"),
                    escape(StringUtils.hasText(payment.getTransactionRef()) ? payment.getTransactionRef() : "-"),
                    formatDateTime(payment.getPaidAt()),
                    formatMoney(payment.getBaseFee()),
                    formatMoney(payment.getOvertimeFee()),
                    formatMoney(payment.getPenaltyFee()),
                    formatMoney(payment.getDiscount()),
                    formatMoney(payment.getDepositDeducted()),
                    formatMoney(payment.getTotalAmount()),
                    formatDateTime(session.getEntryTime()),
                    formatDateTime(session.getExitTime()),
                    paymentsUrl,
                    currentSessionUrl
            );

            sendHtmlEmail(user.getEmail(), "ParkSmart - Biên lai thanh toán #" + payment.getPaymentId(), html, null);
        } catch (Exception ex) {
            log.warn("Failed to send parking receipt email for payment #{} to {}", payment.getPaymentId(), user.getEmail(), ex);
        }
    }

    /** Lịch hẹn là phần thêm: lỗi dựng lịch thì vẫn gửi email QR, chỉ bỏ phần lịch. */
    private BookingCalendarUtil.Event calendarEvent(Booking booking, String bookingsUrl) {
        if (booking.getBookingStartTime() == null) {
            return null;
        }
        try {
            return BookingCalendarUtil.eventFor(booking, bookingsUrl);
        } catch (RuntimeException ex) {
            log.warn("Skip calendar invite for booking #{}", booking.getId(), ex);
            return null;
        }
    }

    private boolean canSendBusinessEmail(User user) {
        if (!StringUtils.hasText(mailUsername)) {
            log.warn("Email not configured. Skip business email send.");
            return false;
        }
        if (user == null || !StringUtils.hasText(user.getEmail())) {
            log.warn("User/email missing. Skip business email send.");
            return false;
        }
        return true;
    }

    /** qrPng khác null thì ảnh QR đi kèm ngay trong email (cid:booking-qr), không cần tải từ đâu. */
    private void sendHtmlEmail(String to, String subject, String html, byte[] qrPng) throws Exception {
        MimeMessage mimeMessage = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, qrPng != null, StandardCharsets.UTF_8.name());
        helper.setFrom(mailUsername);
        helper.setTo(to);
        helper.setSubject(subject);
        helper.setText(html, true);
        if (qrPng != null) {
            helper.addInline(QR_CID, new ByteArrayResource(qrPng), "image/png");
        }
        mailSender.send(mimeMessage);
    }

    /** HTML kèm ảnh QR nhúng (multipart/related); không có QR thì chỉ là phần HTML. */
    private MimeBodyPart htmlWithQr(String html, byte[] qrPng) throws Exception {
        MimeBodyPart htmlPart = new MimeBodyPart();
        htmlPart.setText(html, StandardCharsets.UTF_8.name(), "html");
        if (qrPng == null) {
            return htmlPart;
        }
        MimeBodyPart image = new MimeBodyPart();
        image.setDataHandler(new DataHandler(new ByteArrayDataSource(qrPng, "image/png")));
        image.setContentID("<" + QR_CID + ">");
        image.setDisposition(MimeBodyPart.INLINE);
        image.setFileName("qr-vao-bai.png");
        MimeMultipart related = new MimeMultipart("related");
        related.addBodyPart(htmlPart);
        related.addBodyPart(image);
        MimeBodyPart wrapper = new MimeBodyPart();
        wrapper.setContent(related);
        return wrapper;
    }

    /**
     * Email kèm tệp lịch .ics (METHOD:PUBLISH, không có người tham dự) dưới dạng tệp đính kèm thường:
     * không phải lời mời nên Gmail/Outlook không hỏi "Có tham gia không", khách mở tệp là lưu vào lịch.
     */
    private void sendEmailWithCalendarFile(String to, String subject, String html, byte[] qrPng, String ics) throws Exception {
        MimeMessage message = mailSender.createMimeMessage();
        message.setFrom(new InternetAddress(mailUsername, "ParkSmart", StandardCharsets.UTF_8.name()));
        message.setRecipients(Message.RecipientType.TO, InternetAddress.parse(to));
        message.setSubject(subject, StandardCharsets.UTF_8.name());

        MimeBodyPart attachment = new MimeBodyPart();
        attachment.setDataHandler(new DataHandler(new ByteArrayDataSource(ics.getBytes(StandardCharsets.UTF_8), "application/ics")));
        attachment.setHeader("Content-Transfer-Encoding", "base64");
        attachment.setDisposition(MimeBodyPart.ATTACHMENT);
        attachment.setFileName("parksmart-booking.ics");
        MimeMultipart mixed = new MimeMultipart("mixed");
        mixed.addBodyPart(htmlWithQr(html, qrPng));
        mixed.addBodyPart(attachment);

        message.setContent(mixed);
        message.saveChanges();
        mailSender.send(message);
    }

    private String renderQrBlock(boolean hasQr, String alt) {
        if (!hasQr) {
            return "";
        }
        return """
                <div style="text-align:center;margin:8px 0 20px">
                  <img src="cid:%s" alt="%s" width="240" style="max-width:240px;width:100%%;height:auto;border:1px solid #e5e7eb;border-radius:14px;padding:10px;background:#ffffff" />
                  <div style="margin-top:10px;font-size:12px;color:#64748b">Nếu ứng dụng email chặn hình, bạn vẫn mở được mã QR trong mục Chuyến đi.</div>
                </div>
                """.formatted(QR_CID, escape(alt));
    }

    /**
     * Ảnh QR tạo ngay trên server: mã QR vào bãi là thông tin riêng của khách, không gửi cho dịch vụ ngoài.
     * Mức sửa lỗi L và lề 2 ô giữ mã thưa để camera điện thoại quét ổn định (qrToken là JWT dài).
     */
    static byte[] qrPng(String data) {
        try {
            BitMatrix matrix = new QRCodeWriter().encode(data, BarcodeFormat.QR_CODE, QR_SIZE, QR_SIZE,
                    Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.L,
                            EncodeHintType.MARGIN, 2,
                            EncodeHintType.CHARACTER_SET, StandardCharsets.UTF_8.name()));
            BufferedImage image = new BufferedImage(matrix.getWidth(), matrix.getHeight(), BufferedImage.TYPE_BYTE_BINARY);
            for (int y = 0; y < matrix.getHeight(); y++) {
                for (int x = 0; x < matrix.getWidth(); x++) {
                    image.setRGB(x, y, matrix.get(x, y) ? 0x000000 : 0xFFFFFF);
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (WriterException | IOException ex) {
            log.warn("Cannot render QR image, email goes without it", ex);
            return null;
        }
    }

    private String normalizeBaseUrl(String url) {
        if (!StringUtils.hasText(url)) {
            return "http://localhost:5173";
        }
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private String formatMoney(BigDecimal amount) {
        return MONEY_FORMAT.format(amount != null ? amount : BigDecimal.ZERO);
    }

    private String formatDateTime(LocalDateTime value) {
        return value != null ? value.format(DATE_TIME_FORMATTER) : "-";
    }

    private String escape(String value) {
        return HtmlUtils.htmlEscape(value != null ? value : "-");
    }
}
