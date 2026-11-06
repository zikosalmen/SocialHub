package tn.pagepilot.gateway.rest;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tn.pagepilot.gateway.catalog.CatalogImportService;
import tn.pagepilot.gateway.catalog.CatalogPersistenceService;
import tn.pagepilot.gateway.catalog.CatalogDtos;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoints for catalogue management (XML output).
 * Replaces former SOAP CatalogueService.
 */
@RestController
@RequestMapping("/api/catalogue")
public class CatalogueRestController {

    private final CatalogImportService importService;
    private final CatalogPersistenceService persistenceService;
    private final TenantContextResolver tenants;

    public CatalogueRestController(CatalogImportService importService,
                                   CatalogPersistenceService persistenceService,
                                   TenantContextResolver tenants) {
        this.importService = importService;
        this.persistenceService = persistenceService;
        this.tenants = tenants;
    }

    /**
     * Import catalogue from an XML or CSV/XLSX file.
     * POST /api/catalogue/import  (multipart/form-data)
     * Returns XML importResult.
     */
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
                 produces = "application/xml")
    public ResponseEntity<String> importCatalogue(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam("file") MultipartFile file) throws Exception {

        var tenant = tenants.requireManager(jwt);
        CatalogDtos.ImportResponse resp;
        String filename = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        if (filename.endsWith(".xml")) {
            resp = importService.importXml(tenant.tenantId(), file, null);
        } else {
            resp = importService.importFile(tenant.tenantId(), file, null);
        }
        boolean success = "SUCCEEDED".equals(resp.result().status());
        int count = resp.result().importedRows();
        String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
                "<importResult>" +
                  "<status>" + resp.result().status() + "</status>" +
                  "<itemCount>" + count + "</itemCount>" +
                  (resp.errorCode() != null ? "<errorCode>" + resp.errorCode() + "</errorCode>" : "") +
                "</importResult>";
        return ResponseEntity.status(success ? HttpStatus.OK : HttpStatus.BAD_REQUEST)
                .contentType(MediaType.parseMediaType("application/xml"))
                .body(xml);
    }

    /**
     * Retrieve the current catalogue as XML.
     * GET /api/catalogue  → application/xml
     */
    @GetMapping(produces = "application/xml")
    public ResponseEntity<String> getCatalogue(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        CatalogDtos.CurrentCatalogue current = persistenceService.current(tenant.tenantId());
        if (current == null || current.xml() == null || current.xml().isBlank()) {
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><catalogue xmlns=\"urn:pagepilot:catalogue:v1\"/>");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/xml"))
                .body(current.xml());
    }

    /**
     * Search products — returns catalogue XML (filtering delegated to future service layer).
     * GET /api/catalogue/products?category=...&maxPrice=...&inStockOnly=true
     */
    @GetMapping(value = "/products", produces = "application/xml")
    public ResponseEntity<String> searchProducts(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(defaultValue = "false") boolean inStockOnly) {
        var tenant = tenants.require(jwt);
        CatalogDtos.CurrentCatalogue current = persistenceService.current(tenant.tenantId());
        String xml = (current == null || current.xml() == null || current.xml().isBlank())
                ? "<?xml version=\"1.0\" encoding=\"UTF-8\"?><catalogue xmlns=\"urn:pagepilot:catalogue:v1\"/>"
                : current.xml();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/xml"))
                .body(xml);
    }
}
