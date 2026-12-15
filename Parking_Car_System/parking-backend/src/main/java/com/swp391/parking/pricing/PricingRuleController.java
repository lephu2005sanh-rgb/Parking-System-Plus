package com.swp391.parking.pricing;

import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.entity.User;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Quy tắc giá (hiện chỉ áp dụng cho ô tô; xe máy giữ cách tính cũ). ADMIN sửa bộ chung (không truyền buildingId) hoặc bất kỳ toà nào; MANAGER chỉ sửa toà mình quản lý.
 */
@RestController
@RequestMapping("/api/v1/pricing-rules")
@RequiredArgsConstructor
@Tag(name = "Pricing Rules", description = "Quy tắc giá: trả trước, quá giờ, huỷ, không đến, trần ngày...")
public class PricingRuleController {

    private final PricingRuleService ruleService;
    private final BookingPricingService bookingPricingService;
    private final UserRepository userRepository;

    @Data
    public static class UpdateRuleRequest {
        private Boolean enabled;
        private Map<String, Object> params;
    }

    @Data
    public static class SimulateRequest {
        private Long buildingId;
        /** Bản nháp quy tắc chưa lưu: KEY → {enabled, params}. Bỏ trống = dùng quy tắc đang lưu. */
        private Map<String, Object> rules;
        private BigDecimal hourlyRate;
        private BigDecimal dailyRate;
        private LocalDateTime start;
        private LocalDateTime end;
        private LocalDateTime entry;
        private LocalDateTime exit;
        private LocalDateTime cancelAt;
    }

    @GetMapping
    @Operation(summary = "Danh sách quy tắc đã resolve (toà nhà → chung → mặc định)")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<ApiResponse<List<PricingRuleService.RuleView>>> list(
            @RequestParam(required = false) Long buildingId, Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success(ruleService.list(scope(auth, buildingId))));
    }

    @PutMapping("/{key}")
    @Operation(summary = "Bật/tắt và chỉnh tham số một quy tắc")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<ApiResponse<PricingRuleService.RuleView>> update(
            @PathVariable String key, @RequestParam(required = false) Long buildingId,
            @RequestBody UpdateRuleRequest body, Authentication auth) {
        if (body == null || body.getEnabled() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Thiếu enabled");
        }
        User user = currentUser(auth);
        return ResponseEntity.ok(ApiResponse.success("Đã lưu quy tắc",
                ruleService.update(scope(auth, buildingId), key, body.getEnabled(), body.getParams(),
                        user.getUserId() != null ? user.getUserId().longValue() : null)));
    }

    @DeleteMapping("/{key}")
    @Operation(summary = "Bỏ ghi đè ở cấp này, quay về quy tắc cấp trên")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<ApiResponse<PricingRuleService.RuleView>> reset(
            @PathVariable String key, @RequestParam(required = false) Long buildingId, Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success("Đã đặt lại quy tắc",
                ruleService.reset(scope(auth, buildingId), key)));
    }

    @PostMapping("/simulate")
    @Operation(summary = "Chạy thử quy tắc trên một tình huống, không ghi DB")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<ApiResponse<BookingPricingService.Simulation>> simulate(
            @RequestBody SimulateRequest body, Authentication auth) {
        if (body.getStart() == null || body.getEnd() == null || !body.getEnd().isAfter(body.getStart())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Cần start < end");
        }
        RuleSet rules = ruleService.resolve(scope(auth, body.getBuildingId()));
        if (body.getRules() != null) {
            RuleSet draft = RuleSet.fromMap(body.getRules());
            for (Map.Entry<String, Object> e : body.getRules().entrySet()) {
                PricingRuleKey k = PricingRuleKey.parse(e.getKey());
                if (k == null) throw new AppException(HttpStatus.BAD_REQUEST, "Không có quy tắc '" + e.getKey() + "'");
                RuleSet.Rule r = draft.get(k);
                rules = rules.with(k, r.enabled(), PricingRuleService.validate(k, r.params()));
            }
        }
        return ResponseEntity.ok(ApiResponse.success(bookingPricingService.simulate(rules, body.getHourlyRate(),
                body.getDailyRate(), body.getStart(), body.getEnd(), body.getEntry(), body.getExit(), body.getCancelAt())));
    }

    @GetMapping("/summary")
    @Operation(summary = "Quy tắc đang áp dụng ở một toà nhà, viết cho khách đọc")
    public ResponseEntity<ApiResponse<List<String>>> summary(
            @RequestParam(required = false) Long buildingId,
            @RequestParam(defaultValue = "HOURLY") String bookingType,
            @RequestParam(defaultValue = "true") boolean car) {
        RuleSet rules = car ? ruleService.resolve(buildingId) : RuleSet.legacy();
        return ResponseEntity.ok(ApiResponse.success(PricingEngine.customerSummary(rules, bookingType)));
    }

    /** ADMIN: theo tham số (null = bộ chung). MANAGER: luôn là toà được gán, cấm sửa toà khác. */
    private Long scope(Authentication auth, Long requested) {
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        if (admin) return requested;
        User user = currentUser(auth);
        if (user.getAssignedBuilding() == null) {
            throw new AppException(HttpStatus.FORBIDDEN, "Manager chưa được gán toà nhà, không thể quản lý quy tắc giá");
        }
        Long own = user.getAssignedBuilding().getId();
        if (requested != null && !requested.equals(own)) {
            throw new AppException(HttpStatus.FORBIDDEN, "Không có quyền với quy tắc giá của toà nhà khác");
        }
        return own;
    }

    private User currentUser(Authentication auth) {
        return userRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "Không tìm thấy user hiện tại"));
    }
}
