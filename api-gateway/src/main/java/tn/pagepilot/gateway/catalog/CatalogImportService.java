package tn.pagepilot.gateway.catalog;

import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Chooses a source adapter and records a tenant-scoped result for every attempted import. */
@Service
public final class CatalogImportService {
    private final Map<SourceType, ProductSource> sources;
    private final CatalogPersistenceService persistence;

    public CatalogImportService(List<ProductSource> adapters, CatalogPersistenceService persistence) {
        this.sources = adapters.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(ProductSource::type, source -> source));
        this.persistence = persistence;
    }

    public CatalogDtos.Preview previewFile(MultipartFile file, Map<String, String> mapping) {
        ProductSource source = fileSource(file);
        return source.preview(new ImportContext(file, null, mapping, null, null, null, null));
    }

    public CatalogDtos.ImportResponse importFile(java.util.UUID tenantId, MultipartFile file, Map<String, String> mapping) {
        SourceType type = fileType(file);
        return run(tenantId, type, new ImportContext(file, null, mapping, null, null, null, null));
    }

    public CatalogDtos.ImportResponse importXml(java.util.UUID tenantId, MultipartFile file, MultipartFile xsd) {
        return run(tenantId, SourceType.XML, new ImportContext(file, xsd, Map.of(), null, null, null, null));
    }

    public CatalogDtos.ImportResponse importRest(java.util.UUID tenantId, CatalogDtos.RestImportRequest request) {
        return run(tenantId, SourceType.REST, new ImportContext(null, null, Map.of(), request, null, null, null));
    }

    public CatalogDtos.ImportResponse importDatabase(java.util.UUID tenantId, CatalogDtos.DatabaseImportRequest request) {
        return run(tenantId, SourceType.DATABASE, new ImportContext(null, null, Map.of(), null, request, null, null));
    }

    public CatalogDtos.ImportResponse importMongodb(java.util.UUID tenantId, CatalogDtos.MongoImportRequest request) {
        return run(tenantId, SourceType.MONGODB, new ImportContext(null, null, Map.of(), null, null, request, null));
    }

    public CatalogDtos.ImportResponse importSupabase(java.util.UUID tenantId, CatalogDtos.SupabaseImportRequest request) {
        return run(tenantId, SourceType.SUPABASE, new ImportContext(null, null, Map.of(), null, null, null, request));
    }

    private CatalogDtos.ImportResponse run(java.util.UUID tenantId, SourceType type, ImportContext context) {
        try {
            List<ProductRecord> records = sources.get(type).load(context);
            CatalogDtos.ImportResult result = persistence.saveSuccess(tenantId, type, records);
            return new CatalogDtos.ImportResponse(result, null, "Catalogue imported successfully");
        } catch (CatalogImportException invalidSource) {
            CatalogDtos.ImportResult result = persistence.saveFailure(tenantId, type, invalidSource.code());
            return new CatalogDtos.ImportResponse(result, invalidSource.code(), invalidSource.getMessage());
        } catch (RuntimeException failure) {
            CatalogDtos.ImportResult result = persistence.saveFailure(tenantId, type, "IMPORT_FAILED");
            return new CatalogDtos.ImportResponse(result, "IMPORT_FAILED", "The catalogue import failed safely");
        }
    }

    private ProductSource fileSource(MultipartFile file) {
        return sources.get(fileType(file));
    }

    private static SourceType fileType(MultipartFile file) {
        if (file == null || file.getOriginalFilename() == null) {
            throw new CatalogImportException("FILE_REQUIRED", "Choose a file to import");
        }
        String filename = file.getOriginalFilename().toLowerCase(java.util.Locale.ROOT);
        if (filename.endsWith(".csv")) {
            return SourceType.CSV;
        }
        if (filename.endsWith(".xlsx") || filename.endsWith(".xls")) {
            return SourceType.EXCEL;
        }
        if (filename.endsWith(".sql")) {
            return SourceType.SQL_DUMP;
        }
        if (filename.endsWith(".json") || filename.endsWith(".jsonl") || filename.endsWith(".mongo")) {
            return SourceType.MONGO_DUMP;
        }
        throw new CatalogImportException("FILE_TYPE_INVALID", "Supported formats: .csv, .xlsx, .xls, .sql, .json, .jsonl, .mongo");
    }
}
