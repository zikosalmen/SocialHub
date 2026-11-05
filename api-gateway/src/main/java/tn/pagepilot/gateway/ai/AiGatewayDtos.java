package tn.pagepilot.gateway.ai;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AiGatewayDtos {
    private AiGatewayDtos() {
    }

    public record InboxEventItem(
            UUID id,
            String externalPageId,
            String externalItemId,
            String senderId,
            String eventType,
            String bodyText,
            Instant occurredAt,
            Instant replyWindowExpiresAt,
            boolean isWithinWindow,
            Instant replySentAt,
            String replyExternalId) {
    }

    public record DraftReplyRequest(
            @Size(max = 16) String language) {
    }

    public record DraftReplyResponse(
            String status,
            String reply,
            double confidence,
            List<String> evidenceProductIds,
            String provider,
            String model) {
    }

    public record GeneratePostRequest(
            @NotBlank @Size(max = 280) String objective,
            @NotBlank @Size(max = 16) String language,
            @Size(max = 20) List<String> productIds,
            @Min(1) @Max(5) int variantCount) {
    }

    public record PostVariantItem(
            String variantId,
            String body,
            List<String> evidenceProductIds) {
    }

    public record GeneratePostResponse(
            String status,
            List<PostVariantItem> variants,
            double confidence,
            List<String> evidenceProductIds,
            String provider,
            String model) {
    }
}

