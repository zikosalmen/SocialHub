package tn.pagepilot.gateway.catalog;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Connects only to operator-allowlisted hosts and relations using a bounded read-only query. */
@Component
public final class DatabaseProductSource implements ProductSource {
    private static final int MAX_ROWS = 10_000;
    private static final Pattern HOST = Pattern.compile("(?i)(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*\\.?");
    private static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z_][A-Za-z0-9_$]{0,62}");
    private static final List<String> FIELDS = List.of(
            "id", "name", "category", "price", "currency", "stock", "discountedPrice", "description", "url");
    private static final Set<String> REQUIRED = Set.of("id", "name", "category", "price", "currency", "stock");
    private final Set<String> allowedHosts;
    private final Set<String> allowedRelations;

    public DatabaseProductSource(
            @Value("${pagepilot.connectors.database.allowed-hosts:}") String hostList,
            @Value("${pagepilot.connectors.database.allowed-relations:}") String relationList) {
        this.allowedHosts = csvSet(hostList);
        this.allowedRelations = csvSet(relationList);
    }

    @Override
    public SourceType type() {
        return SourceType.DATABASE;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        CatalogDtos.DatabaseImportRequest request = context.databaseRequest();
        if (request == null) {
            throw new CatalogImportException("DATABASE_CONFIG_REQUIRED", "Database source settings are required");
        }
        validateHostAndRelation(request);
        Map<String, String> columns = validateColumnMap(request.columns());
        String jdbcUrl = jdbcUrl(request);
        Properties credentials = new Properties();
        credentials.setProperty("user", request.username());
        credentials.setProperty("password", request.password());
        try (Connection connection = DriverManager.getConnection(jdbcUrl, credentials)) {
            connection.setReadOnly(true);
            connection.setAutoCommit(false);
            try (Statement statement = connection.createStatement()) {
                statement.setQueryTimeout(8);
                if (request.databaseType() == CatalogDtos.DatabaseType.POSTGRESQL) {
                    statement.execute("SET TRANSACTION READ ONLY");
                } else {
                    statement.execute("START TRANSACTION READ ONLY");
                }
            }
            Relation relation = discoverRelation(connection, request);
            Map<String, String> actualColumns = discoverColumns(connection, request, relation, columns);
            String sql = selectSql(connection.getMetaData(), relation.actualName(), actualColumns);
            List<ProductRecord> result = new ArrayList<>();
            Set<String> ids = new HashSet<>();
            try (var statement = connection.createStatement()) {
                statement.setQueryTimeout(8);
                statement.setMaxRows(MAX_ROWS + 1);
                try (ResultSet rows = statement.executeQuery(sql)) {
                    while (rows.next()) {
                        if (result.size() == MAX_ROWS) {
                            throw new CatalogImportException("TOO_MANY_ROWS", "The database query may return at most 10,000 products");
                        }
                        ProductRecord product = ProductRecordValidator.validate(record(rows, columns));
                        if (!ids.add(product.id())) {
                            throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "A product id occurs more than once");
                        }
                        result.add(product);
                    }
                }
            }
            connection.rollback();
            return List.copyOf(result);
        } catch (CatalogImportException known) {
            throw known;
        } catch (SQLException | NumberFormatException invalidSource) {
            throw new CatalogImportException("DATABASE_READ_FAILED", "The allowlisted database source could not be read safely");
        }
    }

    private void validateHostAndRelation(CatalogDtos.DatabaseImportRequest request) {
        String host = request.host() == null ? "" : request.host().strip().toLowerCase(Locale.ROOT);
        int port = request.port() == null ? -1 : request.port();
        int expectedPort = request.databaseType() == CatalogDtos.DatabaseType.POSTGRESQL ? 5432 : 3306;
        if (!HOST.matcher(host).matches() || port < 1 || port > 65535
                || !allowedHosts.contains(host) && !allowedHosts.contains(host + ":" + port)) {
            throw new CatalogImportException("DATABASE_HOST_REJECTED", "The database host and port are not operator-allowlisted");
        }
        String relation = request.tableOrView() == null ? "" : request.tableOrView().strip();
        if (!IDENTIFIER.matcher(relation).matches() || !allowedRelations.contains(relation.toLowerCase(Locale.ROOT))) {
            throw new CatalogImportException("DATABASE_RELATION_REJECTED", "The selected table or view is not operator-allowlisted");
        }
        if (request.password() == null || request.password().isBlank() || request.password().length() > 512
                || request.password().contains("\r") || request.password().contains("\n")
                || request.username() == null || !IDENTIFIER.matcher(request.username()).matches()) {
            throw new CatalogImportException("DATABASE_CREDENTIALS_INVALID", "The database credentials have an invalid format");
        }
        if (request.database() == null || !IDENTIFIER.matcher(request.database()).matches()) {
            throw new CatalogImportException("DATABASE_NAME_INVALID", "The database name has an invalid format");
        }
        if (port != expectedPort && !allowedHosts.contains(host + ":" + port)) {
            throw new CatalogImportException("DATABASE_PORT_REJECTED", "A custom database port must be explicitly allowlisted");
        }
    }

    private static Map<String, String> validateColumnMap(Map<String, String> requested) {
        if (requested == null || requested.size() < 6 || requested.size() > 9
                || !FIELDS.containsAll(requested.keySet()) || !requested.keySet().containsAll(REQUIRED)) {
            throw new CatalogImportException("DATABASE_MAPPING_INVALID", "Map each required product field to a source column");
        }
        Set<String> unique = new HashSet<>();
        for (String column : requested.values()) {
            if (column == null || !IDENTIFIER.matcher(column).matches()
                    || !unique.add(column.toLowerCase(Locale.ROOT))) {
                throw new CatalogImportException("DATABASE_MAPPING_INVALID", "Database columns must be unique simple identifiers");
            }
        }
        return Map.copyOf(requested);
    }

    private static Relation discoverRelation(Connection connection, CatalogDtos.DatabaseImportRequest request)
            throws SQLException {
        DatabaseMetaData metadata = connection.getMetaData();
        String[] types = {"TABLE", "VIEW"};
        try (ResultSet tables = metadata.getTables(connection.getCatalog(), currentSchema(connection),
                request.tableOrView(), types)) {
            while (tables.next()) {
                String name = tables.getString("TABLE_NAME");
                String type = tables.getString("TABLE_TYPE");
                if (request.tableOrView().equalsIgnoreCase(name) && ("TABLE".equalsIgnoreCase(type) || "VIEW".equalsIgnoreCase(type))) {
                    return new Relation(name, tables.getString("TABLE_SCHEM"), tables.getString("TABLE_CAT"));
                }
            }
        }
        throw new CatalogImportException("DATABASE_RELATION_MISSING", "The allowlisted table or view was not found");
    }

    private static Map<String, String> discoverColumns(Connection connection,
            CatalogDtos.DatabaseImportRequest request, Relation relation, Map<String, String> mapping) throws SQLException {
        Map<String, String> available = new HashMap<>();
        try (ResultSet columns = connection.getMetaData().getColumns(
                relation.catalog(), relation.schema(), relation.actualName(), null)) {
            while (columns.next()) {
                String name = columns.getString("COLUMN_NAME");
                available.put(name.toLowerCase(Locale.ROOT), name);
            }
        }
        Map<String, String> actual = new HashMap<>();
        for (var entry : mapping.entrySet()) {
            String sourceName = available.get(entry.getValue().toLowerCase(Locale.ROOT));
            if (sourceName == null) {
                throw new CatalogImportException("DATABASE_COLUMN_MISSING", "A mapped database column was not found");
            }
            actual.put(entry.getKey(), sourceName);
        }
        return Map.copyOf(actual);
    }

    private static String selectSql(DatabaseMetaData metadata, String relationName, Map<String, String> columns)
            throws SQLException {
        String quote = metadata.getIdentifierQuoteString();
        if (quote == null || quote.isBlank()) {
            quote = "\"";
        } else {
            quote = quote.strip();
        }
        List<String> selected = new ArrayList<>();
        for (String field : FIELDS) {
            String actual = columns.get(field);
            if (actual != null) {
                selected.add(quote + actual + quote + " AS " + quote + field + quote);
            }
        }
        return "SELECT " + String.join(", ", selected) + " FROM " + quote + relationName + quote;
    }

    private static ProductRecord record(ResultSet row, Map<String, String> columns) throws SQLException {
        String id = text(row, "id");
        String name = text(row, "name");
        String category = text(row, "category");
        String priceValue = text(row, "price");
        String currency = text(row, "currency");
        String stockValue = text(row, "stock");
        String discountValue = columns.containsKey("discountedPrice") ? text(row, "discountedPrice") : null;
        String description = columns.containsKey("description") ? text(row, "description") : null;
        String url = columns.containsKey("url") ? text(row, "url") : null;
        BigDecimal price = priceValue == null ? null : new BigDecimal(priceValue);
        BigDecimal discount = discountValue == null || discountValue.isBlank() ? null : new BigDecimal(discountValue);
        int stock = stockValue == null ? -1 : Integer.parseInt(stockValue);
        return new ProductRecord(id, name, category, description, price, discount, currency, stock, url);
    }

    private static String text(ResultSet row, String alias) throws SQLException {
        Object value = row.getObject(alias);
        return value == null ? null : value.toString();
    }

    private static String currentSchema(Connection connection) {
        try {
            return connection.getSchema();
        } catch (SQLException | AbstractMethodError unsupported) {
            return null;
        }
    }

    private static String jdbcUrl(CatalogDtos.DatabaseImportRequest request) {
        String host = request.host().strip();
        if (request.databaseType() == CatalogDtos.DatabaseType.POSTGRESQL) {
            return "jdbc:postgresql://" + host + ":" + request.port() + "/" + request.database()
                    + "?sslmode=verify-full&connectTimeout=3&socketTimeout=8&ApplicationName=pagepilot-import";
        }
        return "jdbc:mysql://" + host + ":" + request.port() + "/" + request.database()
                + "?sslMode=VERIFY_IDENTITY&connectTimeout=3000&socketTimeout=8000&allowPublicKeyRetrieval=false";
    }

    private static Set<String> csvSet(String value) {
        if (value == null || value.isBlank()) {
            return Set.of();
        }
        return java.util.Arrays.stream(value.split(","))
                .map(String::strip)
                .filter(part -> !part.isEmpty())
                .map(part -> part.toLowerCase(Locale.ROOT))
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    private record Relation(String actualName, String schema, String catalog) {
    }
}
