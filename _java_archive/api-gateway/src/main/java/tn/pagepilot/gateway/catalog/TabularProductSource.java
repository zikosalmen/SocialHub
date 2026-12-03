package tn.pagepilot.gateway.catalog;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.web.multipart.MultipartFile;

abstract class TabularProductSource implements ProductSource {
    static final int MAX_FILE_BYTES = 10 * 1024 * 1024;
    static final int MAX_DATA_ROWS = 10_000;
    private static final int MAX_COLUMNS = 50;
    private static final int MAX_ERRORS = 100;
    private static final List<String> FIELDS = List.of(
            "id", "name", "category", "price", "currency", "stock",
            "discountedPrice", "description", "url");
    private static final Set<String> REQUIRED_FIELDS = Set.of("id", "name", "category", "price", "currency", "stock");

    protected abstract List<List<String>> readRows(MultipartFile file);

    @Override
    public List<ProductRecord> load(ImportContext context) {
        ParsedRows parsed = parseRows(readRows(requireFile(context.file())), context.columns(), false);
        if (!parsed.errors().isEmpty()) {
            CatalogDtos.RowError error = parsed.errors().getFirst();
            throw new CatalogImportException(error.code(), error.message(), error.row(), null);
        }
        return parsed.products();
    }

    @Override
    public CatalogDtos.Preview preview(ImportContext context) {
        MultipartFile file = requireFile(context.file());
        ParsedRows parsed = parseRows(readRows(file), context.columns(), true);
        return new CatalogDtos.Preview(
                parsed.products().stream().limit(20).toList(), parsed.products().size(), parsed.errors());
    }

    private static ParsedRows parseRows(List<List<String>> table, Map<String, String> requestedMapping, boolean allowErrors) {
        if (table.isEmpty()) {
            throw new CatalogImportException("EMPTY_FILE", "The uploaded file has no header row");
        }
        List<String> headers = table.getFirst().stream().map(TabularProductSource::cleanHeader).toList();
        if (headers.isEmpty() || headers.size() > MAX_COLUMNS) {
            throw new CatalogImportException("INVALID_HEADER", "The file must have between 1 and 50 columns");
        }
        Map<String, Integer> headerIndexes = new HashMap<>();
        for (int index = 0; index < headers.size(); index++) {
            String normalized = normalizeHeader(headers.get(index));
            if (normalized.isEmpty() || headerIndexes.putIfAbsent(normalized, index) != null) {
                throw new CatalogImportException("INVALID_HEADER", "The file contains an empty or duplicate column name");
            }
        }
        Map<String, String> mapping;
        if (requestedMapping == null || requestedMapping.isEmpty()) {
            Map<String, String> detected = new HashMap<>();
            for (String field : FIELDS) {
                if (headerIndexes.containsKey(field)) {
                    detected.put(field, field);
                }
            }
            mapping = Map.copyOf(detected);
        } else {
            mapping = Map.copyOf(requestedMapping);
        }
        if (!FIELDS.containsAll(mapping.keySet())) {
            throw new CatalogImportException("INVALID_MAPPING", "The column mapping contains an unknown product field");
        }
        Map<String, Integer> fieldIndexes = new HashMap<>();
        for (String field : REQUIRED_FIELDS) {
            String column = mapping.get(field);
            Integer index = column == null ? null : headerIndexes.get(normalizeHeader(column));
            if (index == null) {
                throw new CatalogImportException("MISSING_COLUMN", "A required product column is missing: " + field);
            }
            fieldIndexes.put(field, index);
        }
        for (String field : FIELDS) {
            String column = mapping.get(field);
            if (!fieldIndexes.containsKey(field) && column != null) {
                Integer index = headerIndexes.get(normalizeHeader(column));
                if (index == null) {
                    throw new CatalogImportException("INVALID_MAPPING", "A mapped optional column is missing: " + field);
                }
                fieldIndexes.put(field, index);
            }
        }

        if (table.size() - 1 > MAX_DATA_ROWS) {
            throw new CatalogImportException("TOO_MANY_ROWS", "The file may contain at most 10,000 product rows");
        }
        List<ProductRecord> products = new ArrayList<>();
        Set<String> productIds = new HashSet<>();
        List<CatalogDtos.RowError> errors = new ArrayList<>();
        for (int rowIndex = 1; rowIndex < table.size(); rowIndex++) {
            List<String> cells = table.get(rowIndex);
            if (cells.stream().allMatch(value -> value == null || value.isBlank())) {
                continue;
            }
            int displayedRow = rowIndex + 1;
            try {
                ProductRecord parsed = ProductRecordValidator.validate(product(cells, fieldIndexes));
                if (!productIds.add(parsed.id())) {
                    throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "A product id occurs more than once");
                }
                products.add(parsed);
            } catch (RuntimeException invalid) {
                if (errors.size() < MAX_ERRORS) {
                    String code = invalid instanceof CatalogImportException catalog ? catalog.code() : "INVALID_ROW";
                    errors.add(new CatalogDtos.RowError(displayedRow, code,
                            "Row " + displayedRow + " has missing or invalid product data"));
                }
                if (!allowErrors) {
                    break;
                }
            }
        }
        return new ParsedRows(List.copyOf(products), List.copyOf(errors));
    }

    private static ProductRecord product(List<String> cells, Map<String, Integer> columns) {
        String id = cell(cells, columns, "id").strip();
        String name = cell(cells, columns, "name").strip();
        String category = cell(cells, columns, "category").strip();
        String priceValue = cell(cells, columns, "price").strip();
        String currency = cell(cells, columns, "currency").strip().toUpperCase(Locale.ROOT);
        String stockValue = cell(cells, columns, "stock").strip();
        BigDecimal price = decimal(priceValue);
        BigDecimal discount = optionalDecimal(cell(cells, columns, "discountedPrice"));
        int stock = Integer.parseInt(stockValue);
        String description = optional(cell(cells, columns, "description"));
        String url = optional(cell(cells, columns, "url"));
        return new ProductRecord(id, name, category, description, price, discount, currency, stock, url);
    }

    private static String cell(List<String> cells, Map<String, Integer> columns, String field) {
        Integer index = columns.get(field);
        if (index == null || index >= cells.size()) {
            return "";
        }
        String value = cells.get(index);
        return value == null ? "" : value;
    }

    private static BigDecimal decimal(String value) {
        return new BigDecimal(value).setScale(2, RoundingMode.UNNECESSARY);
    }

    private static BigDecimal optionalDecimal(String value) {
        return value == null || value.isBlank() ? null : decimal(value.strip());
    }

    private static String optional(String value) {
        String cleaned = value == null ? "" : value.strip();
        return cleaned.isEmpty() ? null : cleaned;
    }

    private static MultipartFile requireFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new CatalogImportException("FILE_REQUIRED", "Choose a non-empty CSV or Excel file");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new CatalogImportException("FILE_TOO_LARGE", "File must not exceed 10 MB");
        }
        return file;
    }

    static void checkFileSize(MultipartFile file) {
        requireFile(file);
    }

    private static String cleanHeader(String value) {
        if (value == null) {
            return "";
        }
        String result = value.strip();
        return result.startsWith("\uFEFF") ? result.substring(1).strip() : result;
    }

    private static String normalizeHeader(String value) {
        return cleanHeader(value).toLowerCase(Locale.ROOT);
    }

    private record ParsedRows(List<ProductRecord> products, List<CatalogDtos.RowError> errors) {
    }
}
