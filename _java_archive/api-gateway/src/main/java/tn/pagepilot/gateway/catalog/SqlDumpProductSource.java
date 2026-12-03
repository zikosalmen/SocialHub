package tn.pagepilot.gateway.catalog;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Parses SQL dump files (.sql) containing INSERT INTO statements.
 * Extracts column headers and row data safely without executing arbitrary SQL.
 */
@Component
public final class SqlDumpProductSource extends TabularProductSource {

    private static final List<String> DEFAULT_COLUMNS = List.of(
            "id", "name", "category", "price", "currency", "stock",
            "discountedPrice", "description", "url");

    private static final Pattern INSERT_HEADER_PATTERN = Pattern.compile(
            "(?i)INSERT\\s+INTO\\s+[`\"'\\[]?\\w+[`\"'\\]]?\\s*(?:\\(([^)]+)\\))?\\s*VALUES",
            Pattern.DOTALL);

    @Override
    public SourceType type() {
        return SourceType.SQL_DUMP;
    }

    @Override
    protected List<List<String>> readRows(MultipartFile file) {
        checkFileSize(file);
        if (file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".sql")) {
            throw new CatalogImportException("FILE_TYPE_INVALID", "Choose a .sql dump file");
        }
        String sql;
        try {
            sql = new String(file.getBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new CatalogImportException("FILE_READ_FAILED", "Could not read uploaded SQL file");
        }

        String cleanedSql = stripComments(sql);
        List<String> headers = null;
        List<List<String>> rows = new ArrayList<>();

        Matcher matcher = INSERT_HEADER_PATTERN.matcher(cleanedSql);

        while (matcher.find()) {
            String colsGroup = matcher.group(1);
            List<String> currentHeaders;
            if (colsGroup != null && !colsGroup.isBlank()) {
                currentHeaders = parseColumnList(colsGroup);
            } else {
                currentHeaders = null;
            }

            int valuesStart = matcher.end();
            int statementEnd = findStatementEnd(cleanedSql, valuesStart);
            String valuesPart = cleanedSql.substring(valuesStart, statementEnd);

            List<List<String>> tuples = parseValuesTuples(valuesPart);
            for (List<String> tuple : tuples) {
                if (currentHeaders == null) {
                    currentHeaders = DEFAULT_COLUMNS.subList(0, Math.min(tuple.size(), DEFAULT_COLUMNS.size()));
                }
                if (headers == null) {
                    headers = currentHeaders;
                }
                rows.add(tuple);
            }
        }

        if (rows.isEmpty() || headers == null) {
            throw new CatalogImportException("SQL_NO_INSERTS", "No valid INSERT INTO statements found in the SQL file");
        }

        List<List<String>> result = new ArrayList<>();
        result.add(headers);
        result.addAll(rows);
        return result;
    }

    private static String stripComments(String sql) {
        StringBuilder sb = new StringBuilder(sql.length());
        int i = 0;
        int len = sql.length();
        boolean inString = false;
        char quoteChar = 0;

        while (i < len) {
            char c = sql.charAt(i);

            if (inString) {
                sb.append(c);
                if (c == quoteChar) {
                    if (i + 1 < len && sql.charAt(i + 1) == quoteChar) {
                        sb.append(sql.charAt(i + 1));
                        i += 2;
                        continue;
                    }
                    if (i > 0 && sql.charAt(i - 1) == '\\') {
                        i++;
                        continue;
                    }
                    inString = false;
                }
                i++;
                continue;
            }

            if (c == '-' && i + 1 < len && sql.charAt(i + 1) == '-') {
                while (i < len && sql.charAt(i) != '\n' && sql.charAt(i) != '\r') {
                    i++;
                }
                continue;
            }
            if (c == '#') {
                while (i < len && sql.charAt(i) != '\n' && sql.charAt(i) != '\r') {
                    i++;
                }
                continue;
            }
            if (c == '/' && i + 1 < len && sql.charAt(i + 1) == '*') {
                i += 2;
                while (i + 1 < len && !(sql.charAt(i) == '*' && sql.charAt(i + 1) == '/')) {
                    i++;
                }
                i += 2;
                continue;
            }

            if (c == '\'' || c == '"') {
                inString = true;
                quoteChar = c;
            }
            sb.append(c);
            i++;
        }
        return sb.toString();
    }

    private static List<String> parseColumnList(String colsGroup) {
        List<String> list = new ArrayList<>();
        for (String col : colsGroup.split(",")) {
            String clean = col.trim().replaceAll("^[`\"'\\[]+|[`\"'\\]]+$", "");
            if (!clean.isEmpty()) {
                list.add(clean);
            }
        }
        return list;
    }

    private static int findStatementEnd(String sql, int start) {
        int i = start;
        int len = sql.length();
        boolean inString = false;
        char quote = 0;

        while (i < len) {
            char c = sql.charAt(i);
            if (inString) {
                if (c == quote) {
                    if (i + 1 < len && sql.charAt(i + 1) == quote) {
                        i += 2;
                        continue;
                    }
                    inString = false;
                }
                i++;
                continue;
            }
            if (c == '\'' || c == '"') {
                inString = true;
                quote = c;
            } else if (c == ';') {
                return i;
            } else if (c == 'I' || c == 'i') {
                if (i + 6 <= len && sql.substring(i, i + 6).equalsIgnoreCase("INSERT")) {
                    return i;
                }
            }
            i++;
        }
        return len;
    }

    private static List<List<String>> parseValuesTuples(String valuesPart) {
        List<List<String>> tuples = new ArrayList<>();
        int i = 0;
        int len = valuesPart.length();

        while (i < len) {
            while (i < len && valuesPart.charAt(i) != '(') {
                i++;
            }
            if (i >= len) break;
            i++; // skip '('

            List<String> values = new ArrayList<>();
            StringBuilder currentVal = new StringBuilder();
            boolean inString = false;
            char quote = 0;

            while (i < len) {
                char c = valuesPart.charAt(i);
                if (inString) {
                    if (c == quote) {
                        if (i + 1 < len && valuesPart.charAt(i + 1) == quote) {
                            currentVal.append(quote);
                            i += 2;
                            continue;
                        }
                        if (i > 0 && valuesPart.charAt(i - 1) == '\\') {
                            currentVal.append(c);
                            i++;
                            continue;
                        }
                        inString = false;
                        i++;
                        continue;
                    }
                    currentVal.append(c);
                    i++;
                    continue;
                }

                if (c == '\'' || c == '"') {
                    inString = true;
                    quote = c;
                    i++;
                    continue;
                }
                if (c == ',') {
                    values.add(cleanValue(currentVal.toString()));
                    currentVal.setLength(0);
                    i++;
                    continue;
                }
                if (c == ')') {
                    values.add(cleanValue(currentVal.toString()));
                    currentVal.setLength(0);
                    i++;
                    break;
                }
                currentVal.append(c);
                i++;
            }
            if (!values.isEmpty()) {
                tuples.add(values);
            }
        }
        return tuples;
    }

    private static String cleanValue(String val) {
        String trimmed = val.trim();
        if (trimmed.equalsIgnoreCase("NULL") || trimmed.equalsIgnoreCase("null")) {
            return "";
        }
        return trimmed;
    }
}

