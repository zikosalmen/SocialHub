package tn.pagepilot.gateway.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class CatalogDtos {
    private CatalogDtos() {
    }

    public record RestImportRequest(
            @NotBlank @Size(max = 2048) String url,
            @Size(max = 4096) String bearerToken,
            @NotBlank @Size(max = 128) String itemsPointer,
            @NotNull @Size(min = 6, max = 9) Map<String, @NotBlank @Size(max = 256) String> fields) {
    }

    public record DatabaseImportRequest(
            @NotNull DatabaseType databaseType,
            @NotBlank @Size(max = 253) String host,
            @NotNull Integer port,
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,63}") String database,
            @NotBlank @Size(max = 128) String username,
            @NotBlank @Size(max = 512) String password,
            @NotBlank @Size(max = 128) String tableOrView,
            @NotNull @Size(min = 6, max = 9) Map<String, @NotBlank @Size(max = 128) String> columns) {
    }

    public enum DatabaseType {
        POSTGRESQL,
        MYSQL
    }

    public record ImportResult(
            UUID importId,
            String sourceType,
            String status,
            int importedRows,
            int added,
            int updated,
            int removed,
            Instant importedAt) {
    }

    public record ImportHistory(List<ImportResult> imports) {
    }

    public record ImportResponse(ImportResult result, String errorCode, String message) {
    }

    public record CurrentCatalogue(String xml, int productCount, Instant updatedAt) {
    }

    public record Preview(List<ProductRecord> sample, int validRows, List<RowError> errors) {
    }

    public record RowError(int row, String code, String message) {
    }

    public record MongoImportRequest(
            @NotBlank @Size(max = 1024) String connectionUri,
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,63}") String database,
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,63}") String collection,
            @NotNull @Size(min = 6, max = 9) Map<String, @NotBlank @Size(max = 128) String> fields) {
    }

    public record SupabaseImportRequest(
            @NotBlank @Size(max = 512) String projectUrl,
            @NotBlank @Size(max = 512) String apiKey,
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,63}") String tableName,
            @NotNull @Size(min = 6, max = 9) Map<String, @NotBlank @Size(max = 128) String> columns) {
    }
}
