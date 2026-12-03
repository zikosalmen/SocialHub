package tn.pagepilot.gateway.rest;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tn.pagepilot.gateway.ai.AiGatewayService;
import tn.pagepilot.gateway.ai.AiGatewayDtos;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoint for AI content generation (Facebook post drafts).
 * Replaces former SOAP ContentService.
 * XML in, XML out.
 */
@RestController
@RequestMapping("/api/content")
public class ContentRestController {

    private final AiGatewayService aiService;
    private final TenantContextResolver tenants;

    public ContentRestController(AiGatewayService aiService, TenantContextResolver tenants) {
        this.aiService = aiService;
        this.tenants = tenants;
    }

    /**
     * Generate Facebook post variants.
     * POST /api/content/generate-post  (application/xml → application/xml)
     * Input XML: &lt;generatePostRequest&gt;&lt;objective&gt;...&lt;/objective&gt;&lt;language&gt;fr&lt;/language&gt;&lt;variants&gt;3&lt;/variants&gt;&lt;/generatePostRequest&gt;
     */
    @PostMapping(value = "/generate-post",
                 consumes = "application/xml",
                 produces = "application/xml")
    public ResponseEntity<String> generatePost(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody String xmlRequest) {
        var tenant = tenants.require(jwt);
        try {
            var factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            var builder = factory.newDocumentBuilder();
            var doc = builder.parse(new java.io.ByteArrayInputStream(
                    xmlRequest.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            String objective = getElement(doc, "objective");
            String language = getElement(doc, "language");
            String variantsStr = getElement(doc, "variants");
            int variantCount = variantsStr != null ? Integer.parseInt(variantsStr.strip()) : 3;
            if (language == null || language.isBlank()) language = "fr";
            if (objective == null || objective.isBlank()) objective = "Promouvoir nos produits";

            AiGatewayDtos.GeneratePostResponse result = aiService.generatePostDrafts(
                    tenant.tenantId(),
                    new AiGatewayDtos.GeneratePostRequest(
                            objective, language, java.util.List.of(), variantCount));

            var sb = new StringBuilder(
                    "<?xml version=\"1.0\" encoding=\"UTF-8\"?><generatePostResponse>" +
                    "<status>" + result.status() + "</status>");
            if (result.variants() != null) {
                for (var v : result.variants()) {
                    sb.append("<variant>")
                      .append("<variantId>").append(v.variantId()).append("</variantId>")
                      .append("<body><![CDATA[").append(v.body()).append("]]></body>")
                      .append("</variant>");
                }
            }
            sb.append("</generatePostResponse>");

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body(sb.toString());
        } catch (Exception e) {
            return ResponseEntity.badRequest()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><error><message><![CDATA[" +
                            e.getMessage() + "]]></message></error>");
        }
    }

    private String getElement(org.w3c.dom.Document doc, String name) {
        var list = doc.getElementsByTagName(name);
        if (list.getLength() == 0) return null;
        return list.item(0).getTextContent().strip();
    }
}
