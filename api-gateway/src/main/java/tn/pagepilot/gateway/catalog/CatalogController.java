package tn.pagepilot.gateway.catalog;

import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

@RestController
@RequestMapping("/api/catalogues")
public final class CatalogController {
    private final CatalogImportService imports;
    private final CatalogPersistenceService persistence;
    private final TenantContextResolver tenants;

    public CatalogController(CatalogImportService imports, CatalogPersistenceService persistence,
            TenantContextResolver tenants) {
        this.imports = imports;
        this.persistence = persistence;
        this.tenants = tenants;
    }

    @PostMapping(path = "/preview/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CatalogDtos.Preview previewFile(
            @AuthenticationPrincipal Jwt jwt,
            @RequestPart("file") MultipartFile file,
            @RequestPart(value = "mapping", required = false) Map<String, String> mapping) {
        tenants.require(jwt);
        return imports.previewFile(file, mapping);
    }

    @PostMapping(path = "/import/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importFile(
            @AuthenticationPrincipal Jwt jwt,
            @RequestPart("file") MultipartFile file,
            @RequestPart(value = "mapping", required = false) Map<String, String> mapping) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importFile(tenant.tenantId(), file, mapping));
    }

    @PostMapping(path = "/import/xml", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importXml(
            @AuthenticationPrincipal Jwt jwt,
            @RequestPart("file") MultipartFile file,
            @RequestPart(value = "xsd", required = false) MultipartFile xsd) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importXml(tenant.tenantId(), file, xsd));
    }

    @PostMapping(path = "/import/rest", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importRest(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CatalogDtos.RestImportRequest request) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importRest(tenant.tenantId(), request));
    }

    @PostMapping(path = "/import/database", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importDatabase(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CatalogDtos.DatabaseImportRequest request) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importDatabase(tenant.tenantId(), request));
    }

    @PostMapping(path = "/import/mongodb", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importMongodb(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CatalogDtos.MongoImportRequest request) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importMongodb(tenant.tenantId(), request));
    }

    @PostMapping(path = "/import/supabase", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CatalogDtos.ImportResponse> importSupabase(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CatalogDtos.SupabaseImportRequest request) {
        var tenant = tenants.requireManager(jwt);
        return importResponse(imports.importSupabase(tenant.tenantId(), request));
    }

    @GetMapping("/current")
    public ResponseEntity<CatalogDtos.CurrentCatalogue> current(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        CatalogDtos.CurrentCatalogue current = persistence.current(tenant.tenantId());
        return current == null ? ResponseEntity.notFound().build() : ResponseEntity.ok(current);
    }

    @GetMapping(value = "/current.xml", produces = MediaType.APPLICATION_XML_VALUE)
    public ResponseEntity<String> currentXml(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        CatalogDtos.CurrentCatalogue current = persistence.current(tenant.tenantId());
        return current == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok().contentType(MediaType.APPLICATION_XML).body(current.xml());
    }

    @GetMapping("/history")
    public CatalogDtos.ImportHistory history(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        return persistence.history(tenant.tenantId());
    }

    private static ResponseEntity<CatalogDtos.ImportResponse> importResponse(CatalogDtos.ImportResponse response) {
        return ResponseEntity.status("SUCCEEDED".equals(response.result().status())
                ? HttpStatus.OK : HttpStatus.BAD_REQUEST).body(response);
    }
}
