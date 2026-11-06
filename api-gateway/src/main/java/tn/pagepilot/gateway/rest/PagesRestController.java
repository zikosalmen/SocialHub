package tn.pagepilot.gateway.rest;

import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tn.pagepilot.gateway.meta.MetaConnectionRepository;
import tn.pagepilot.gateway.meta.MetaDtos;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoint for managing connected Facebook pages.
 * XML output representation.
 */
@RestController
@RequestMapping("/api/pages")
public class PagesRestController {

    private final MetaConnectionRepository metaRepo;
    private final TenantContextResolver tenants;

    public PagesRestController(MetaConnectionRepository metaRepo, TenantContextResolver tenants) {
        this.metaRepo = metaRepo;
        this.tenants = tenants;
    }

    /**
     * GET /api/pages  → application/xml
     * Returns list of Facebook pages connected to this tenant.
     */
    @GetMapping(produces = "application/xml")
    public ResponseEntity<String> getPages(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        List<MetaDtos.ConnectedPage> pages = metaRepo.pages(tenant.tenantId());

        var sb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><connectedPages>");
        for (var p : pages) {
            sb.append("<page>")
              .append("<id>").append(p.pageId()).append("</id>")
              .append("<name><![CDATA[").append(p.name()).append("]]></name>")
              .append("<connectedAt>").append(p.connectedAt() != null ? p.connectedAt().toString() : "").append("</connectedAt>")
              .append("<enabled>").append(p.enabled()).append("</enabled>")
              .append("</page>");
        }
        sb.append("</connectedPages>");

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/xml"))
                .body(sb.toString());
    }

    /**
     * DELETE /api/pages/{pageId}  → application/xml
     * Disconnects a Facebook page from this tenant.
     */
    @DeleteMapping(value = "/{pageId}", produces = "application/xml")
    public ResponseEntity<String> disconnectPage(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String pageId) {
        var tenant = tenants.requireManager(jwt);
        metaRepo.disconnectPage(tenant.tenantId(), pageId);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/xml"))
                .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><disconnectResult><status>OK</status><pageId>" + pageId + "</pageId></disconnectResult>");
    }
}
