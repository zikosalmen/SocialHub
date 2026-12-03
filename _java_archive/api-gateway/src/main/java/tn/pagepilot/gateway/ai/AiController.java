package tn.pagepilot.gateway.ai;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

@RestController
@RequestMapping("/api")
public class AiController {
    private final AiGatewayService aiService;
    private final TenantContextResolver tenantResolver;

    public AiController(AiGatewayService aiService, TenantContextResolver tenantResolver) {
        this.aiService = aiService;
        this.tenantResolver = tenantResolver;
    }

    @GetMapping("/inbox/events")
    public List<AiGatewayDtos.InboxEventItem> listInboxEvents(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(name = "limit", defaultValue = "30") int limit) {
        var context = tenantResolver.require(jwt);
        return aiService.listInboxEvents(context.tenantId(), limit);
    }

    @PostMapping("/inbox/events/{eventId}/ai-draft")
    public AiGatewayDtos.DraftReplyResponse draftReply(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID eventId,
            @RequestBody(required = false) AiGatewayDtos.DraftReplyRequest request) {
        var context = tenantResolver.require(jwt);
        String language = request == null ? null : request.language();
        return aiService.draftReplyForEvent(context.tenantId(), eventId, language);
    }

    @PostMapping("/posts/generate")
    public AiGatewayDtos.GeneratePostResponse generatePost(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody AiGatewayDtos.GeneratePostRequest request) {
        var context = tenantResolver.require(jwt);
        return aiService.generatePostDrafts(context.tenantId(), request);
    }
}

