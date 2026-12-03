package tn.pagepilot.gateway.meta;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/meta/webhooks")
public final class MetaWebhookController {
    private final MetaWebhookService webhooks;

    public MetaWebhookController(MetaWebhookService webhooks) {
        this.webhooks = webhooks;
    }

    @GetMapping(produces = MediaType.TEXT_PLAIN_VALUE)
    public String verify(@RequestParam(name = "hub.mode", required = false) String mode,
            @RequestParam(name = "hub.verify_token", required = false) String verifyToken,
            @RequestParam(name = "hub.challenge", required = false) String challenge) {
        return webhooks.verifyChallenge(mode, verifyToken, challenge);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public MetaDtos.WebhookQueued receive(@RequestHeader(name = "X-Hub-Signature-256", required = false) String signature,
            HttpServletRequest request) {
        long contentLength = request.getContentLengthLong();
        if (contentLength > MetaWebhookService.MAX_BODY_BYTES) {
            throw new MetaFlowException(org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE,
                    "The webhook payload exceeds 1 MB");
        }
        try {
            byte[] body = request.getInputStream().readNBytes(MetaWebhookService.MAX_BODY_BYTES + 1);
            if (body.length > MetaWebhookService.MAX_BODY_BYTES) {
                throw new MetaFlowException(org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE,
                        "The webhook payload exceeds 1 MB");
            }
            return webhooks.enqueue(body, signature);
        } catch (IOException unreadable) {
            throw new MetaFlowException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "The webhook payload could not be read");
        }
    }
}
