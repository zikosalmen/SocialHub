package tn.pagepilot.gateway.meta;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/meta")
public final class MetaController {
    private final MetaIntegrationService integration;

    public MetaController(MetaIntegrationService integration) {
        this.integration = integration;
    }

    @PostMapping("/oauth/start")
    public MetaDtos.OAuthStart start(@AuthenticationPrincipal Jwt jwt) {
        return integration.start(jwt);
    }

    @GetMapping("/oauth/callback")
    public MetaDtos.OAuthPending callback(
            @org.springframework.web.bind.annotation.RequestParam(name = "code", required = false) String code,
            @org.springframework.web.bind.annotation.RequestParam(name = "state", required = false) String state,
            @org.springframework.web.bind.annotation.RequestParam(name = "error", required = false) String error) {
        if (error != null) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "Meta authorization was declined");
        }
        return integration.callback(code, state);
    }

    @PostMapping("/oauth/{flowId}/select")
    public MetaDtos.ConnectedPage selectPage(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID flowId,
            @Valid @RequestBody MetaDtos.SelectPageRequest request) {
        return integration.selectPage(jwt, flowId, request.pageId());
    }

    @GetMapping("/pages")
    public MetaDtos.ConnectedPages pages(@AuthenticationPrincipal Jwt jwt) {
        return integration.pages(jwt);
    }

    @DeleteMapping("/pages/{pageId}")
    public ResponseEntity<Void> disconnect(@AuthenticationPrincipal Jwt jwt, @PathVariable String pageId) {
        integration.disconnect(jwt, pageId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/pages/{pageId}/posts")
    public MetaDtos.ActionResponse publishPost(@AuthenticationPrincipal Jwt jwt, @PathVariable String pageId,
            @Valid @RequestBody MetaDtos.PublishRequest request) {
        return integration.publishPost(jwt, pageId, request.message());
    }

    @PostMapping("/events/{eventId}/reply")
    public MetaDtos.ActionResponse reply(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID eventId,
            @Valid @RequestBody MetaDtos.ReplyRequest request) {
        return integration.reply(jwt, eventId, request.message());
    }
}
