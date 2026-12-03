package tn.pagepilot.gateway.tenant;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class OnboardingRepository {
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};
    private static final TypeReference<Set<String>> STRING_SET = new TypeReference<>() {};

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public OnboardingRepository(JdbcTemplate jdbc, ObjectMapper objectMapper, Clock clock) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public void save(UUID tenantId, OnboardingDtos.SaveRequest request) {
        String languages = writeJson(request.languages().stream().map(String::strip).toList());
        String services = writeJson(request.enabledServices().stream().map(String::strip).sorted().toList());
        Instant now = clock.instant();
        Object[] values = {
                request.brandName().strip(), request.tone().strip(), languages,
                clean(request.rules()), clean(request.examples()), clean(request.hours()),
                clean(request.shippingPolicy()), clean(request.returnPolicy()), services, Timestamp.from(now), tenantId
        };
        int updated = jdbc.update("""
                UPDATE tenant_onboarding SET brand_name = ?, tone = ?, languages_json = ?, rules_text = ?,
                    examples_text = ?, hours_text = ?, shipping_policy = ?, return_policy = ?,
                    enabled_services_json = ?, updated_at = ? WHERE tenant_id = ?
                """, values);
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO tenant_onboarding (tenant_id, brand_name, tone, languages_json, rules_text,
                        examples_text, hours_text, shipping_policy, return_policy, enabled_services_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, tenantId, request.brandName().strip(), request.tone().strip(), languages,
                    clean(request.rules()), clean(request.examples()), clean(request.hours()),
                    clean(request.shippingPolicy()), clean(request.returnPolicy()), services, Timestamp.from(now));
        }
    }

    public OnboardingDtos.OnboardingResponse find(UUID tenantId) {
        List<OnboardingDtos.OnboardingResponse> rows = jdbc.query("""
                SELECT brand_name, tone, languages_json, rules_text, examples_text, hours_text,
                    shipping_policy, return_policy, enabled_services_json, updated_at
                FROM tenant_onboarding WHERE tenant_id = ?
                """, (rs, rowNum) -> new OnboardingDtos.OnboardingResponse(
                rs.getString("brand_name"), rs.getString("tone"),
                readJson(rs.getString("languages_json"), STRING_LIST), rs.getString("rules_text"),
                rs.getString("examples_text"), rs.getString("hours_text"),
                rs.getString("shipping_policy"), rs.getString("return_policy"),
                Set.copyOf(readJson(rs.getString("enabled_services_json"), STRING_SET)),
                rs.getTimestamp("updated_at").toInstant()), tenantId);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Could not save onboarding settings", invalid);
        }
    }

    private <T> T readJson(String value, TypeReference<T> type) {
        try {
            return objectMapper.readValue(value, type);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Stored onboarding settings are invalid", invalid);
        }
    }

    private static String clean(String value) {
        return value == null ? "" : value.strip();
    }
}
