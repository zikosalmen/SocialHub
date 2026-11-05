package tn.pagepilot.gateway.catalog;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CatalogRepository {
    private final JdbcTemplate jdbc;

    public CatalogRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void lockTenant(UUID tenantId) {
        jdbc.queryForObject("SELECT id FROM tenants WHERE id = ? FOR UPDATE", UUID.class, tenantId);
    }

    public Optional<StoredCatalogue> findCatalogue(UUID tenantId) {
        List<StoredCatalogue> result = jdbc.query("""
                SELECT xml_content, product_count, updated_at
                FROM tenant_catalogues WHERE tenant_id = ?
                """, (rs, rowNum) -> new StoredCatalogue(
                rs.getString("xml_content"), rs.getInt("product_count"),
                rs.getTimestamp("updated_at").toInstant()), tenantId);
        return result.stream().findFirst();
    }

    public void saveCatalogue(UUID tenantId, String xml, int count, Instant updatedAt) {
        int updated = jdbc.update("""
                UPDATE tenant_catalogues SET xml_content = ?, product_count = ?, updated_at = ?
                WHERE tenant_id = ?
                """, xml, count, updatedAt, tenantId);
        if (updated == 0) {
            jdbc.update("""
                    INSERT INTO tenant_catalogues(tenant_id, xml_content, product_count, updated_at)
                    VALUES (?, ?, ?, ?)
                    """, tenantId, xml, count, updatedAt);
        }
    }

    public void saveHistory(CatalogDtos.ImportResult result, UUID tenantId, String safeErrorCode) {
        jdbc.update("""
                INSERT INTO catalogue_import_history(
                    id, tenant_id, source_type, status, imported_rows,
                    added_count, updated_count, removed_count, safe_error_code, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, result.importId(), tenantId, result.sourceType(), result.status(),
                result.importedRows(), result.added(), result.updated(), result.removed(),
                safeErrorCode, result.importedAt());
    }

    public List<CatalogDtos.ImportResult> history(UUID tenantId) {
        return jdbc.query("""
                SELECT id, source_type, status, imported_rows, added_count, updated_count,
                       removed_count, created_at
                FROM catalogue_import_history WHERE tenant_id = ?
                ORDER BY created_at DESC LIMIT 100
                """, (rs, rowNum) -> new CatalogDtos.ImportResult(
                rs.getObject("id", UUID.class), rs.getString("source_type"), rs.getString("status"),
                rs.getInt("imported_rows"), rs.getInt("added_count"), rs.getInt("updated_count"),
                rs.getInt("removed_count"), rs.getTimestamp("created_at").toInstant()), tenantId);
    }

    public record StoredCatalogue(String xml, int productCount, Instant updatedAt) {
    }
}
