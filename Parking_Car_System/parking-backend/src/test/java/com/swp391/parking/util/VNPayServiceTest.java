package com.swp391.parking.util;

import com.swp391.parking.config.VNPayConfig;
import com.swp391.parking.service.VNPayService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.util.UriComponentsBuilder;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class VNPayServiceTest {

    private static VNPayService service(String tmn, String secret, boolean mock) {
        VNPayConfig c = new VNPayConfig();
        c.setTmnCode(tmn);
        c.setHashSecret(secret);
        c.setPayUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        c.setReturnUrl("http://localhost:5173/payment/result");
        VNPayService s = new VNPayService(c);
        ReflectionTestUtils.setField(s, "mockEnabled", mock);
        ReflectionTestUtils.setField(s, "frontendBaseUrl", "http://localhost:5173/");
        return s;
    }

    private static Map<String, String> query(String url) {
        Map<String, String> out = new HashMap<>();
        UriComponentsBuilder.fromUriString(url).build().getQueryParams()
                .forEach((k, v) -> out.put(k, URLDecoder.decode(v.get(0), StandardCharsets.US_ASCII)));
        return out;
    }

    @Test
    void realGatewaySignsUrlWithBankCodeExpiryAndVerifies() {
        VNPayService s = service("TESTTMN1", "SECRETKEY123", true);
        String url = s.createPaymentUrl(42, new BigDecimal("10000"), "Coc booking #7", "1.2.3.4", "vnpayqr");

        assertThat(url).startsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?");
        assertThat(s.isMock()).isFalse();
        Map<String, String> p = query(url);
        assertThat(p).containsEntry("vnp_Amount", "1000000")
                .containsEntry("vnp_BankCode", "VNPAYQR")
                .containsEntry("vnp_TmnCode", "TESTTMN1")
                .containsKey("vnp_ExpireDate");
        assertThat(Long.parseLong(p.get("vnp_ExpireDate")) - Long.parseLong(p.get("vnp_CreateDate"))).isPositive();
        assertThat(s.parsePaymentId(p.get("vnp_TxnRef"))).isEqualTo(42);

        // Chữ ký của chính URL phải kiểm lại được; sửa số tiền là hỏng chữ ký.
        assertThat(s.verifyIpn(new HashMap<>(p))).isTrue();
        Map<String, String> tampered = new HashMap<>(p);
        tampered.put("vnp_Amount", "100");
        assertThat(s.verifyIpn(tampered)).isFalse();
    }

    @Test
    void unknownMethodLetsVnpayAsk() {
        VNPayService s = service("TESTTMN1", "SECRETKEY123", false);
        assertThat(query(s.createPaymentUrl(1, BigDecimal.TEN, "x #1", null, "bitcoin"))).doesNotContainKey("vnp_BankCode");
        assertThat(VNPayService.normalizeBankCode(" intcard ")).isEqualTo("INTCARD");
    }

    @Test
    void mockGatewayRoundTripsThroughReturnUrl() {
        VNPayService s = service("", "", true);
        assertThat(s.isMock()).isTrue();
        assertThat(s.isAvailable()).isTrue();

        String url = s.createPaymentUrl(9, new BigDecimal("35000"), "Phi do xe session #3", null, "VNPAYQR");
        assertThat(url).startsWith("http://localhost:5173/payment/mock?");
        String txnRef = query(url).get("vnp_TxnRef");

        Map<String, String> ok = query(s.buildMockReturnUrl(txnRef, new BigDecimal("35000"), "Phi do xe session #3", "VNPAYQR", true));
        assertThat(ok).containsEntry("vnp_ResponseCode", "00").containsEntry("vnp_Amount", "3500000").containsEntry("vnp_CardType", "QRCODE");
        assertThat(s.verifyIpn(new HashMap<>(ok))).isTrue();

        Map<String, String> cancel = query(s.buildMockReturnUrl(txnRef, new BigDecimal("35000"), "x #3", null, false));
        assertThat(cancel).containsEntry("vnp_ResponseCode", "24");
    }

    @Test
    void noGatewayWithoutCredentialsOrMockFlag() {
        VNPayService s = service("", "", false);
        assertThat(s.isAvailable()).isFalse();
        assertThat(s.verifyIpn(new HashMap<>(Map.of("vnp_SecureHash", "abc")))).isFalse();
        assertThatThrownBy(() -> s.buildMockReturnUrl("1-1", BigDecimal.ONE, "x", null, true)).isInstanceOf(IllegalStateException.class);
    }
}
