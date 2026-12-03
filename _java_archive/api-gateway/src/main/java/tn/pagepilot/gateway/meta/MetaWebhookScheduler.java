package tn.pagepilot.gateway.meta;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Processes durable, signature-verified deliveries away from Meta's request thread. */
@Component
public class MetaWebhookScheduler {
    private final MetaWebhookService webhooks;

    public MetaWebhookScheduler(MetaWebhookService webhooks) {
        this.webhooks = webhooks;
    }

    @Scheduled(fixedDelayString = "${pagepilot.meta.webhook.poll-interval-ms:250}")
    public void processOneDelivery() {
        webhooks.processNextDelivery();
    }
}
