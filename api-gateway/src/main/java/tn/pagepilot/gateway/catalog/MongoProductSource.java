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
 * Imports products from MongoDB Atlas via the Atlas Data API (REST).
 * Does NOT require the MongoDB Java driver.
 */
@Component
public final class MongoProductSource implements ProductSource {
    private static final int MAX_ROWS = 10_000;
    private final ObjectMapper objectMapper;

    public MongoProductSource(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public SourceType type() {
        return SourceType.MONGODB;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        CatalogDtos.MongoImportRequest req = context.mongoRequest();
        if (req == null) {
            throw new CatalogImportException("MONGO_CONFIG_REQUIRED", "MongoDB source settings are required");
        }
        // connectionUri format: https://data.mongodb-api.com/app/APP_ID/endpoint/data/v1
        // Optionally with ?apiKey=KEY query param
        String dataApiUrl = req.connectionUri().stripTrailing().replaceAll("/$", "")
                + "/action/find";
        String body;
        try {
            body = objectMapper.writeValueAsString(Map.of(
                    "dataSource", "Cluster0",
                    "database", req.database(),
                    "collection", req.collection(),
                    "limit", MAX_ROWS));
        } catch (Exception e) {
            throw new CatalogImportException("MONGO_REQUEST_FAILED", "Could not build MongoDB request");
        }
        String apiKey = extractApiKey(req.connectionUri());
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .build();
        HttpRequest httpReq = HttpRequest.newBuilder()
                .uri(URI.create(dataApiUrl))
                .header("Content-Type", "application/json")
                .header("api-key", apiKey != null ? apiKey : "")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .timeout(Duration.ofSeconds(15))
                .build();
        HttpResponse<String> response;
        try {
            response = client.send(httpReq, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new CatalogImportException("MONGO_CONNECT_FAILED",
                    "Could not connect to MongoDB Atlas Data API: " + e.getMessage());
        }
        if (response.statusCode() != 200) {
            throw new CatalogImportException("MONGO_API_ERROR",
                    "MongoDB Atlas Data API returned HTTP " + response.statusCode());
        }
        Map<String, String> fieldMapping = req.fields();
        try {
            JsonNode root = objectMapper.readTree(response.body());
            JsonNode documents = root.get("documents");
            if (documents == null || !documents.isArray()) {
                throw new CatalogImportException("MONGO_INVALID_RESPONSE",
                        "No 'documents' array in MongoDB response");
            }
            List<ProductRecord> records = new ArrayList<>();
            for (JsonNode doc : documents) {
                records.add(ProductRecordValidator.validate(mapDocument(doc, fieldMapping)));
            }
            return List.copyOf(records);
        } catch (CatalogImportException known) {
            throw known;
        } catch (Exception e) {
            throw new CatalogImportException("MONGO_PARSE_FAILED",
                    "Could not parse MongoDB response: " + e.getMessage());
        }
    }

    private static ProductRecord mapDocument(JsonNode doc, Map<String, String> fieldMapping) {
        String id       = textField(doc, fieldMapping.getOrDefault("id", "id"));
        String name     = textField(doc, fieldMapping.getOrDefault("name", "name"));
        String category = textField(doc, fieldMapping.getOrDefault("category", "category"));
        String priceStr = textField(doc, fieldMapping.getOrDefault("price", "price"));
        String currency = textField(doc, fieldMapping.getOrDefault("currency", "currency"));
        String stockStr = textField(doc, fieldMapping.getOrDefault("stock", "stock"));
        String discountStr = textField(doc, fieldMapping.getOrDefault("discountedPrice", "discountedPrice"));
        String description = textField(doc, fieldMapping.getOrDefault("description", "description"));
        String url      = textField(doc, fieldMapping.getOrDefault("url", "url"));
        BigDecimal price    = priceStr == null ? null : new BigDecimal(priceStr);
        BigDecimal discount = (discountStr == null || discountStr.isBlank()) ? null : new BigDecimal(discountStr);
        int stock = stockStr == null ? 0 : Integer.parseInt(stockStr);
        return new ProductRecord(id, name, category, description, price, discount,
                currency != null ? currency : "TND", stock, url);
    }

    private static String textField(JsonNode doc, String fieldName) {
        JsonNode node = doc.get(fieldName);
        if (node == null || node.isNull()) return null;
        // Handle MongoDB extended JSON types
        if (node.isObject() && node.has("$oid"))           return node.get("$oid").asText();
        if (node.isObject() && node.has("$numberDecimal")) return node.get("$numberDecimal").asText();
        return node.asText();
    }

    private static String extractApiKey(String uri) {
        if (uri != null && uri.contains("apiKey=")) {
            String[] parts = uri.split("[?&]");
            for (String part : parts) {
                if (part.startsWith("apiKey=")) {
                    return part.substring(7);
                }
            }
        }
        return null;
    }
}
