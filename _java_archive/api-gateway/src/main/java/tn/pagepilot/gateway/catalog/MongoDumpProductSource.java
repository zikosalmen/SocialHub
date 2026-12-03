package tn.pagepilot.gateway.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.MappingIterator;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Parses MongoDB export files (.json, .jsonl, .mongo).
 * Supports both JSON array format (mongoexport --jsonArray) and newline-delimited JSON Lines (standard mongoexport).
 * Automatically unboxes MongoDB BSON extended JSON types like $oid, $numberDecimal, and $numberInt.
 */
@Component
public final class MongoDumpProductSource implements ProductSource {

    private static final int MAX_FILE_BYTES = 10 * 1024 * 1024;
    private static final int MAX_DATA_ROWS = 10_000;
    private static final int MAX_ERRORS = 100;

    private final ObjectMapper objectMapper;

    public MongoDumpProductSource(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public SourceType type() {
        return SourceType.MONGO_DUMP;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        ParsedResult result = parseFile(context, false);
        if (!result.errors().isEmpty()) {
            CatalogDtos.RowError error = result.errors().getFirst();
            throw new CatalogImportException(error.code(), error.message(), error.row(), null);
        }
        return result.products();
    }

    @Override
    public CatalogDtos.Preview preview(ImportContext context) {
        ParsedResult result = parseFile(context, true);
        return new CatalogDtos.Preview(
                result.products().stream().limit(20).toList(),
                result.products().size(),
                result.errors());
    }

    private ParsedResult parseFile(ImportContext context, boolean allowErrors) {
        MultipartFile file = context.file();
        if (file == null || file.isEmpty()) {
            throw new CatalogImportException("FILE_REQUIRED", "Choose a MongoDB export file (.json, .jsonl)");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new CatalogImportException("FILE_TOO_LARGE", "The file exceeds the 10 MB limit");
        }
        String filename = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase(Locale.ROOT) : "";
        if (!filename.endsWith(".json") && !filename.endsWith(".jsonl") && !filename.endsWith(".mongo")) {
            throw new CatalogImportException("FILE_TYPE_INVALID", "Choose a .json, .jsonl or .mongo export file");
        }

        String content;
        try {
            content = new String(file.getBytes(), StandardCharsets.UTF_8).trim();
        } catch (IOException e) {
            throw new CatalogImportException("FILE_READ_FAILED", "Could not read MongoDB export file");
        }

        if (content.isEmpty()) {
            throw new CatalogImportException("EMPTY_FILE", "The MongoDB export file is empty");
        }

        List<JsonNode> documents = new ArrayList<>();
        try {
            if (content.startsWith("[")) {
                JsonNode array = objectMapper.readTree(content);
                if (array.isArray()) {
                    for (JsonNode item : array) {
                        if (item.isObject()) documents.add(item);
                    }
                }
            } else {
                MappingIterator<JsonNode> it = objectMapper.readerFor(JsonNode.class).readValues(content);
                while (it.hasNext()) {
                    JsonNode node = it.next();
                    if (node.isObject()) documents.add(node);
                }
            }
        } catch (Exception e) {
            throw new CatalogImportException("INVALID_JSON", "The file is not a valid JSON or JSONL format: " + e.getMessage());
        }

        if (documents.isEmpty()) {
            throw new CatalogImportException("EMPTY_FILE", "No JSON documents found in the file");
        }
        if (documents.size() > MAX_DATA_ROWS) {
            throw new CatalogImportException("TOO_MANY_ROWS", "The file contains " + documents.size() + " documents, exceeding the 10,000 limit");
        }

        Map<String, String> mapping = context.columns() != null ? context.columns() : Map.of();
        List<ProductRecord> products = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        List<CatalogDtos.RowError> errors = new ArrayList<>();

        for (int i = 0; i < documents.size(); i++) {
            int rowNum = i + 1;
            JsonNode doc = documents.get(i);
            try {
                ProductRecord record = mapDocument(doc, mapping);
                ProductRecord validated = ProductRecordValidator.validate(record);
                if (!ids.add(validated.id())) {
                    throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "Duplicate product ID: " + validated.id());
                }
                products.add(validated);
            } catch (CatalogImportException cie) {
                if (!allowErrors) throw cie;
                if (errors.size() < MAX_ERRORS) {
                    errors.add(new CatalogDtos.RowError(rowNum, cie.code(), cie.getMessage()));
                }
            } catch (Exception ex) {
                if (!allowErrors) {
                    throw new CatalogImportException("INVALID_DOCUMENT", "Error at document " + rowNum + ": " + ex.getMessage());
                }
                if (errors.size() < MAX_ERRORS) {
                    errors.add(new CatalogDtos.RowError(rowNum, "INVALID_DOCUMENT", ex.getMessage()));
                }
            }
        }

        return new ParsedResult(List.copyOf(products), List.copyOf(errors));
    }

    private static ProductRecord mapDocument(JsonNode doc, Map<String, String> mapping) {
        String idKey = mapping.getOrDefault("id", doc.has("_id") ? "_id" : "id");
        String nameKey = mapping.getOrDefault("name", "name");
        String catKey = mapping.getOrDefault("category", "category");
        String priceKey = mapping.getOrDefault("price", "price");
        String currKey = mapping.getOrDefault("currency", "currency");
        String stockKey = mapping.getOrDefault("stock", "stock");
        String discKey = mapping.getOrDefault("discountedPrice", "discountedPrice");
        String descKey = mapping.getOrDefault("description", "description");
        String urlKey = mapping.getOrDefault("url", "url");

        String id = extractString(doc, idKey);
        String name = extractString(doc, nameKey);
        String category = extractString(doc, catKey);
        String priceStr = extractString(doc, priceKey);
        String currency = extractString(doc, currKey);
        String stockStr = extractString(doc, stockKey);
        String discountStr = extractString(doc, discKey);
        String description = extractString(doc, descKey);
        String url = extractString(doc, urlKey);

        BigDecimal price = priceStr == null ? null : new BigDecimal(priceStr);
        BigDecimal discount = (discountStr == null || discountStr.isBlank()) ? null : new BigDecimal(discountStr);
        int stock = stockStr == null ? 0 : (int) Double.parseDouble(stockStr);

        return new ProductRecord(
                id,
                name,
                category,
                description,
                price,
                discount,
                currency != null && !currency.isBlank() ? currency : "TND",
                stock,
                url
        );
    }

    private static String extractString(JsonNode doc, String field) {
        if (field == null || field.isBlank()) return null;
        JsonNode node = doc.get(field);
        if (node == null || node.isNull()) return null;

        // Unbox MongoDB extended JSON types
        if (node.isObject()) {
            if (node.has("$oid")) return node.get("$oid").asText();
            if (node.has("$numberDecimal")) return node.get("$numberDecimal").asText();
            if (node.has("$numberDouble")) return node.get("$numberDouble").asText();
            if (node.has("$numberInt")) return node.get("$numberInt").asText();
            if (node.has("$numberLong")) return node.get("$numberLong").asText();
        }
        return node.asText();
    }

    private record ParsedResult(List<ProductRecord> products, List<CatalogDtos.RowError> errors) {}
}

