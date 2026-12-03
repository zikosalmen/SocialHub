package tn.pagepilot.gateway.meta;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class MetaDtos {
    private MetaDtos() { }

    public record OAuthStart(String authorizationUrl, Instant expiresAt) { }
    public record PageChoice(String pageId, String name) { }
    public record OAuthPending(UUID flowId, List<PageChoice> pages, Instant expiresAt) { }
    public record SelectPageRequest(@NotBlank @Size(max = 128) String pageId) { }
    public record ConnectedPage(String pageId, String name, Instant connectedAt, boolean enabled) { }
    public record ConnectedPages(List<ConnectedPage> pages) { }
    public record PublishRequest(@NotBlank @Size(max = 5000) String message) { }
    public record ReplyRequest(@NotBlank @Size(max = 2000) String message) { }
    public record ActionResponse(String status, String externalId) { }
    public record WebhookAccepted(int acceptedEvents, int duplicates, int ignoredEvents) { }
    public record WebhookQueued(UUID deliveryId, String status) { }
}
