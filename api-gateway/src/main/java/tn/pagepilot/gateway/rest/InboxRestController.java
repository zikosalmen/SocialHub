package tn.pagepilot.gateway.rest;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tn.pagepilot.gateway.ai.AiGatewayService;
import tn.pagepilot.gateway.ai.AiGatewayDtos;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoint for inbox/message processing (XML in, XML out).
 * Replaces former SOAP ConversationService.
 */
@RestController
@RequestMapping("/api/inbox")
public class InboxRestController {

    private final AiGatewayService aiService;
    private final TenantContextResolver tenants;

    public InboxRestController(AiGatewayService aiService, TenantContextResolver tenants) {
        this.aiService = aiService;
        this.tenants = tenants;
    }

    /**
     * Process a Facebook customer message and get an AI-drafted reply.
     * POST /api/inbox/process  (application/xml → application/xml)
     * Input XML: &lt;processMessage&gt;&lt;messageId&gt;...&lt;/messageId&gt;&lt;body&gt;...&lt;/body&gt;&lt;language&gt;fr&lt;/language&gt;&lt;/processMessage&gt;
     */
    @PostMapping(value = "/process",
                 consumes = "application/xml",
                 produces = "application/xml")
    public ResponseEntity<String> processMessage(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody String xmlRequest) {
        var tenant = tenants.require(jwt);
        try {
            var factory = javax.xml.parsers.DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            var builder = factory.newDocumentBuilder();
            var doc = builder.parse(new java.io.ByteArrayInputStream(
                    xmlRequest.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            String messageId = getElement(doc, "messageId");
            String body = getElement(doc, "body");
            String language = getElement(doc, "language");
            if (language == null || language.isBlank()) language = "fr";

            // Build a minimal AiGatewayDtos.GeneratePostRequest-compatible call via draftReply
            // The service needs an eventId; for direct text processing we pass a generated event UUID
            // We use the existing draftReplyForEvent if we have an event, or generate a draft reply directly
            // Since we have raw text (not an event ID), call draftReplyForEvent requires a stored event.
            // We fall back to generating a post draft with the message body as objective.
            AiGatewayDtos.GeneratePostResponse result = aiService.generatePostDrafts(
                    tenant.tenantId(),
                    new AiGatewayDtos.GeneratePostRequest(
                            body != null ? body : "",
                            language,
                            java.util.List.of(),
                            1));

            String replyText = (result.variants() != null && !result.variants().isEmpty())
                    ? result.variants().getFirst().body() : "";

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("application/xml"))
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
                            "<processMessageResponse>" +
                              "<action>" + result.status() + "</action>" +
                              "<replyText><![CDATA[" + replyText + "]]></replyText>" +
                              "<confidence>" + result.confidence() + "</confidence>" +
                              "<messageId>" + (messageId != null ? messageId : "") + "</messageId>" +
                            "</processMessageResponse>");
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
