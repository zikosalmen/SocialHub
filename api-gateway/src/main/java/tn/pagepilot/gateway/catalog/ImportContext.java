package tn.pagepilot.gateway.catalog;

import java.util.Map;
import org.springframework.web.multipart.MultipartFile;

public record ImportContext(
        MultipartFile file,
        MultipartFile xsd,
        Map<String, String> columns,
        CatalogDtos.RestImportRequest restRequest,
        CatalogDtos.DatabaseImportRequest databaseRequest,
        CatalogDtos.MongoImportRequest mongoRequest,
        CatalogDtos.SupabaseImportRequest supabaseRequest) {
}
