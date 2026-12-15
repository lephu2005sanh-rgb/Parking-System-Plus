package com.swp391.parking.pricing;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Bộ quy tắc đã resolve cho một toà nhà (hoặc chụp lại lúc đặt chỗ). Bất biến. */
public final class RuleSet {

    public record Rule(boolean enabled, Map<String, Object> params) {}

    private final Map<PricingRuleKey, Rule> rules;

    private RuleSet(Map<PricingRuleKey, Rule> rules) {
        this.rules = rules;
    }

    public static RuleSet defaults() {
        Map<PricingRuleKey, Rule> m = new EnumMap<>(PricingRuleKey.class);
        for (PricingRuleKey k : PricingRuleKey.values()) {
            m.put(k, new Rule(k.defaultEnabled(), k.defaultParams()));
        }
        return new RuleSet(m);
    }

    /**
     * Mọi quy tắc tắt = cách tính trước khi có quy tắc giá (cọc theo thời gian đặt trước, hoàn trong cửa sổ
     * huỷ cũ, không đến thì mất cọc, không trần/giảm giá). Dùng cho loại xe chưa áp quy tắc (xe máy).
     */
    public static RuleSet legacy() {
        Map<PricingRuleKey, Rule> m = new EnumMap<>(PricingRuleKey.class);
        for (PricingRuleKey k : PricingRuleKey.values()) {
            m.put(k, new Rule(false, k.defaultParams()));
        }
        return new RuleSet(m);
    }

    /** Ghi đè 1 quy tắc; params thiếu khoá nào thì lấy mặc định của khoá đó. */
    public RuleSet with(PricingRuleKey key, boolean enabled, Map<String, Object> params) {
        Map<PricingRuleKey, Rule> m = new EnumMap<>(rules);
        Map<String, Object> merged = new LinkedHashMap<>(key.defaultParams());
        if (params != null) merged.putAll(params);
        m.put(key, new Rule(enabled, java.util.Collections.unmodifiableMap(merged)));
        return new RuleSet(m);
    }

    public boolean on(PricingRuleKey key) {
        return rules.get(key).enabled();
    }

    public Rule get(PricingRuleKey key) {
        return rules.get(key);
    }

    public BigDecimal num(PricingRuleKey key, String param) {
        Object v = rules.get(key).params().get(param);
        if (v == null) v = key.defaultParams().get(param);
        if (v instanceof Number n) return new BigDecimal(n.toString());
        if (v instanceof String s && !s.isBlank()) return new BigDecimal(s.trim());
        return BigDecimal.ZERO;
    }

    public long whole(PricingRuleKey key, String param) {
        return num(key, param).longValue();
    }

    public List<String> strings(PricingRuleKey key, String param) {
        Object v = rules.get(key).params().get(param);
        List<String> out = new ArrayList<>();
        if (v instanceof Collection<?> c) c.forEach(x -> out.add(String.valueOf(x).trim()));
        else if (v instanceof String s) for (String p : s.split(",")) if (!p.isBlank()) out.add(p.trim());
        return out;
    }

    public boolean isHoliday(LocalDate date) {
        String full = date.toString();
        String monthDay = full.substring(5);
        return strings(PricingRuleKey.HOLIDAY_SURCHARGE, "dates").stream()
                .anyMatch(d -> d.equals(full) || d.equals(monthDay));
    }

    /** Dạng map để lưu JSON (snapshot) — key → {enabled, params}. */
    public Map<String, Object> toMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        rules.forEach((k, r) -> {
            Map<String, Object> e = new LinkedHashMap<>();
            e.put("enabled", r.enabled());
            e.put("params", r.params());
            out.put(k.name(), e);
        });
        return out;
    }

    @SuppressWarnings("unchecked")
    public static RuleSet fromMap(Map<String, Object> map) {
        RuleSet rs = defaults();
        if (map == null) return rs;
        for (Map.Entry<String, Object> e : map.entrySet()) {
            PricingRuleKey key = PricingRuleKey.parse(e.getKey());
            if (key == null || !(e.getValue() instanceof Map<?, ?> v)) continue;
            Object enabled = v.get("enabled");
            Object params = v.get("params");
            rs = rs.with(key, Boolean.TRUE.equals(enabled),
                    params instanceof Map<?, ?> p ? (Map<String, Object>) p : null);
        }
        return rs;
    }
}
