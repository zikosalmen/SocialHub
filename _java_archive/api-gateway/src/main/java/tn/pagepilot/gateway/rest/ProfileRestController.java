package tn.pagepilot.gateway.rest;

import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoint for tenant profile management.
 * Replaces former SOAP ProfileService.
 * XML in, XML out.
 */
@RestController
@RequestMapping("/api/profile")
public class ProfileRestController {

    private final JdbcTemplate jdbc;
    private final TenantContextResolver tenants;

    public ProfileRestController(JdbcTemplate jdbc, TenantContextResolver tenants) {
        this.jdbc = jdbc;
        this.tenants = tenants;
    }

    /**
     * GET /api/profile → application/xml
     * Returns current tenant profile as XML.
     */
    @GetMapping(produces = "application/xml")
    public ResponseEntity<String> getProfile(@AuthenticationPrincipal Jwt jwt) {
        var tenant = tenants.require(jwt);
        try {
            var row = jdbc.queryForMap(
                    "SELECT id, name, default_language FROM tenants WHERE id = ?",
                    tenant.tenantId());
            String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
                    "<profileResponse>" +
                      "<tenantId>" + row.get("id") + "</tenantId>" +
                      "<displayName><![CDATA[" + row.get("name") + "]]></displayName>" +
                      "<defaultLanguage>" + row.getOrDefault("default_language", "fr") + "</defaultLanguage>" +
                    "</profileResponse>";
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body(xml);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><error><message>Profile not found</message></error>");
        }
    }

    /**
     * PUT /api/profile  (application/xml → application/xml)
     * Updates tenant profile (displayName and defaultLanguage).
     */
    @PutMapping(consumes = "application/xml", produces = "application/xml")
    public ResponseEntity<String> updateProfile(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody String xmlBody) {
        var tenant = tenants.requireManager(jwt);
        try {
            var factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            var doc = factory.newDocumentBuilder().parse(new java.io.ByteArrayInputStream(
                    xmlBody.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            String name = getElement(doc, "displayName");
            String lang = getElement(doc, "defaultLanguage");
            if (name != null && !name.isBlank()) {
                jdbc.update("UPDATE tenants SET name = ?, default_language = ? WHERE id = ?",
                        name, lang, tenant.tenantId());
            }
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><updateResult><status>OK</status></updateResult>");
        } catch (Exception e) {
            return ResponseEntity.badRequest()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><error><message><![CDATA[" +
                            e.getMessage() + "]]></message></error>");
        }
    }

    private String getElement(org.w3c.dom.Document doc, String name) {
        var list = doc.getElementsByTagName(name);
        return list.getLength() == 0 ? null : list.item(0).getTextContent().strip();
    }
}
