package tn.pagepilot.gateway.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Imports products from Supabase via the PostgREST REST API.
 * Uses only java.net.http — no additional driver needed.
 */
@Component
public final class SupabaseProductSource implements ProductSource {
    private static final int MAX_ROWS = 10_000;
    private final ObjectMapper objectMapper;

    public SupabaseProductSource(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public SourceType type() {
        return SourceType.SUPABASE;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        CatalogDtos.SupabaseImportRequest req = context.supabaseRequest();
        if (req == null) {
            throw new CatalogImportException("SUPABASE_CONFIG_REQUIRED", "Supabase source settings are required");
        }
        String url = req.projectUrl().stripTrailing().replaceAll("/$", "")
                + "/rest/v1/" + req.tableName()
                + "?select=*&limit=" + MAX_ROWS;
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .build();
        HttpRequest httpReq = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .header("apikey", req.apiKey())
                .header("Authorization", "Bearer " + req.apiKey())
                .header("Accept", "application/json")
                .header("Prefer", "count=none")
                .GET()
                .timeout(Duration.ofSeconds(15))
                .build();
        HttpResponse<String> response;
        try {
            response = client.send(httpReq, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new CatalogImportException("SUPABASE_CONNECT_FAILED",
                    "Could not connect to Supabase: " + e.getMessage());
        }
        if (response.statusCode() != 200) {
            throw new CatalogImportException("SUPABASE_API_ERROR",
                    "Supabase returned HTTP " + response.statusCode() + ": " + response.body());
        }
        Map<String, String> columnMapping = req.columns();
        try {
            JsonNode rows = objectMapper.readTree(response.body());
            if (!rows.isArray()) {
                throw new CatalogImportException("SUPABASE_INVALID_RESPONSE",
                        "Expected a JSON array from Supabase");
            }
            List<ProductRecord> records = new ArrayList<>();
            for (JsonNode row : rows) {
                records.add(ProductRecordValidator.validate(mapRow(row, columnMapping)));
            }
            return List.copyOf(records);
        } catch (CatalogImportException known) {
            throw known;
        } catch (Exception e) {
            throw new CatalogImportException("SUPABASE_PARSE_FAILED",
                    "Could not parse Supabase response: " + e.getMessage());
        }
    }

    private static ProductRecord mapRow(JsonNode row, Map<String, String> colMapping) {
        String id          = col(row, colMapping, "id");
        String name        = col(row, colMapping, "name");
        String category    = col(row, colMapping, "category");
        String priceStr    = col(row, colMapping, "price");
        String currency    = col(row, colMapping, "currency");
        String stockStr    = col(row, colMapping, "stock");
        String discountStr = col(row, colMapping, "discountedPrice");
        String description = col(row, colMapping, "description");
        String url         = col(row, colMapping, "url");
        BigDecimal price    = priceStr == null ? null : new BigDecimal(priceStr);
        BigDecimal discount = (discountStr == null || discountStr.isBlank()) ? null : new BigDecimal(discountStr);
        int stock = stockStr == null ? 0 : (int) Double.parseDouble(stockStr);
        return new ProductRecord(id, name, category, description, price, discount,
                currency != null ? currency : "TND", stock, url);
    }

    private static String col(JsonNode row, Map<String, String> mapping, String field) {
        String colName = mapping.getOrDefault(field, field);
        JsonNode node = row.get(colName);
        if (node == null || node.isNull()) return null;
        return node.asText();
    }
}
