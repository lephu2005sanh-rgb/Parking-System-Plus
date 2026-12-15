package com.swp391.parking.pricing;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.swp391.parking.exception.AppException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

/** Đọc/ghi quy tắc giá. Thứ tự áp dụng: riêng toà nhà → chung → mặc định trong code. */
@Slf4j
@Service
@RequiredArgsConstructor
public class PricingRuleService {

    public static final long GLOBAL = 0L;
    private static final Pattern DATE = Pattern.compile("(\\d{4}-)?\\d{2}-\\d{2}");
    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {};

    private final PricingRuleRepository repository;
    private final ObjectMapper objectMapper;

    public record RuleView(String key, String label, String description, boolean enabled,
                           Map<String, Object> params, String source,
                           boolean defaultEnabled, Map<String, Object> defaultParams) {}

    @Transactional(readOnly = true)
    public RuleSet resolve(Long buildingId) {
        RuleSet rules = RuleSet.defaults();
        try {
            rules = apply(rules, repository.findByBuildingKey(GLOBAL));
            if (buildingId != null && buildingId != GLOBAL) {
                rules = apply(rules, repository.findByBuildingKey(buildingId));
            }
        } catch (RuntimeException ex) {
            log.warn("Cannot load pricing rules for building {}; using defaults", buildingId, ex);
        }
        return rules;
    }

    @Transactional(readOnly = true)
    public List<RuleView> list(Long buildingId) {
        Map<String, PricingRule> global = index(repository.findByBuildingKey(GLOBAL));
        Map<String, PricingRule> own = buildingId == null ? Map.of() : index(repository.findByBuildingKey(buildingId));
        RuleSet resolved = resolve(buildingId);
        List<RuleView> out = new ArrayList<>();
        for (PricingRuleKey k : PricingRuleKey.values()) {
            String source = own.containsKey(k.name()) ? "BUILDING" : global.containsKey(k.name()) ? "GLOBAL" : "DEFAULT";
            RuleSet.Rule r = resolved.get(k);
            out.add(new RuleView(k.name(), k.label(), k.description(), r.enabled(), r.params(), source,
                    k.defaultEnabled(), k.defaultParams()));
        }
        return out;
    }

    @Transactional
    public RuleView update(Long buildingId, String rawKey, boolean enabled, Map<String, Object> params, Long userId) {
        PricingRuleKey key = requireKey(rawKey);
        Map<String, Object> clean = validate(key, params == null ? Map.of() : params);
        long bk = buildingId == null ? GLOBAL : buildingId;
        PricingRule row = repository.findByBuildingKeyAndRuleKey(bk, key.name())
                .orElseGet(() -> PricingRule.builder().buildingKey(bk).buildingId(buildingId).ruleKey(key.name()).build());
        row.setEnabled(enabled);
        row.setParamsJson(write(clean));
        row.setUpdatedBy(userId);
        row.setUpdatedAt(LocalDateTime.now());
        repository.save(row);
        return list(buildingId).stream().filter(v -> v.key().equals(key.name())).findFirst().orElseThrow();
    }

    /** Bỏ ghi đè ở cấp này → quay về cấp trên (chung hoặc mặc định). */
    @Transactional
    public RuleView reset(Long buildingId, String rawKey) {
        PricingRuleKey key = requireKey(rawKey);
        long bk = buildingId == null ? GLOBAL : buildingId;
        repository.findByBuildingKeyAndRuleKey(bk, key.name()).ifPresent(repository::delete);
        repository.flush();
        return list(buildingId).stream().filter(v -> v.key().equals(key.name())).findFirst().orElseThrow();
    }

    public String toJson(RuleSet rules) {
        return write(rules.toMap());
    }

    public RuleSet fromJson(String json) {
        if (json == null || json.isBlank()) return RuleSet.defaults();
        try {
            return RuleSet.fromMap(objectMapper.readValue(json, MAP));
        } catch (Exception ex) {
            log.warn("Bad pricing rules snapshot, using defaults", ex);
            return RuleSet.defaults();
        }
    }

    // ── Validation ───────────────────────────────────────────────────────────

    static Map<String, Object> validate(PricingRuleKey key, Map<String, Object> params) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : params.entrySet()) {
            if (!key.defaultParams().containsKey(e.getKey())) {
                throw bad("Quy tắc " + key.label() + " không có tham số '" + e.getKey() + "'");
            }
            if ("dates".equals(e.getKey())) {
                out.put("dates", dates(e.getValue()));
                continue;
            }
            BigDecimal v = number(key, e.getKey(), e.getValue());
            String p = e.getKey();
            switch (p) {
                case "percent", "partialPercent", "keepPercent" -> range(key, p, v, 0, 100);
                case "multiplier" -> range(key, p, v, 1, 5);
                case "startHour", "endHour" -> range(key, p, v, 0, 23);
                case "minHours" -> range(key, p, v, 1, 720);
                case "amount" -> range(key, p, v, 0, 10_000_000);
                case "blockMinutes" -> range(key, p, v, 1, 240);
                default -> range(key, p, v, 0, 10_080);
            }
            out.put(p, v.stripTrailingZeros().scale() <= 0 ? (Object) v.longValueExact() : v.doubleValue());
        }
        if (key == PricingRuleKey.CANCEL_REFUND) {
            RuleSet probe = RuleSet.defaults().with(key, true, out);
            if (probe.whole(key, "partialRefundMinutesBefore") > probe.whole(key, "fullRefundMinutesBefore")) {
                throw bad("Mốc hoàn một phần phải nhỏ hơn hoặc bằng mốc hoàn toàn bộ");
            }
        }
        return out;
    }

    private static List<String> dates(Object raw) {
        List<String> out = new ArrayList<>();
        Collection<?> items = raw instanceof Collection<?> c ? c
                : raw == null ? List.of() : Arrays.asList(String.valueOf(raw).split(","));
        for (Object o : items) {
            String d = String.valueOf(o).trim();
            if (d.isEmpty()) continue;
            if (!DATE.matcher(d).matches()) throw bad("Ngày lễ phải có dạng yyyy-MM-dd hoặc MM-dd: " + d);
            out.add(d);
        }
        return out;
    }

    private static BigDecimal number(PricingRuleKey key, String p, Object v) {
        try {
            return new BigDecimal(String.valueOf(v).trim());
        } catch (RuntimeException ex) {
            throw bad("Tham số '" + p + "' của " + key.label() + " phải là số");
        }
    }

    private static void range(PricingRuleKey key, String p, BigDecimal v, long min, long max) {
        if (v.compareTo(BigDecimal.valueOf(min)) < 0 || v.compareTo(BigDecimal.valueOf(max)) > 0) {
            throw bad("Tham số '" + p + "' của " + key.label() + " phải trong khoảng " + min + "–" + max);
        }
    }

    private static PricingRuleKey requireKey(String raw) {
        PricingRuleKey key = raw == null ? null : PricingRuleKey.parse(raw);
        if (key == null) throw new AppException(HttpStatus.NOT_FOUND, "Không có quy tắc giá '" + raw + "'");
        return key;
    }

    private static AppException bad(String msg) {
        return new AppException(HttpStatus.BAD_REQUEST, msg);
    }

    private RuleSet apply(RuleSet rules, List<PricingRule> rows) {
        for (PricingRule row : rows) {
            PricingRuleKey key = PricingRuleKey.parse(row.getRuleKey());
            if (key == null) continue;
            Map<String, Object> params = null;
            try {
                if (row.getParamsJson() != null && !row.getParamsJson().isBlank()) {
                    params = objectMapper.readValue(row.getParamsJson(), MAP);
                }
            } catch (Exception ex) {
                log.warn("Bad params for pricing rule #{}", row.getId(), ex);
            }
            rules = rules.with(key, Boolean.TRUE.equals(row.getEnabled()), params);
        }
        return rules;
    }

    private static Map<String, PricingRule> index(List<PricingRule> rows) {
        Map<String, PricingRule> m = new HashMap<>();
        rows.forEach(r -> m.put(r.getRuleKey(), r));
        return m;
    }

    private String write(Object o) {
        try {
            return objectMapper.writeValueAsString(o);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
