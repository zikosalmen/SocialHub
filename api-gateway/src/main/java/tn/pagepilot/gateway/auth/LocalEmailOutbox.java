package tn.pagepilot.gateway.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Local-only mailbox for developing the verification flow without an SMTP server. */
@Component
@Profile("local")
public final class LocalEmailOutbox implements EmailDelivery {
    private static final int MAX_MESSAGES = 500;
    private static final Duration RETENTION = Duration.ofMinutes(30);
    private final Clock clock;
    private final Map<String, StoredMessage> messages = new LinkedHashMap<>();

    public LocalEmailOutbox(Clock clock) {
        this.clock = clock;
    }

    @Override
    public synchronized void sendVerification(String email, String link) {
        store(email, "PagePilot email verification", link);
    }

    @Override
    public synchronized void sendPasswordReset(String email, String link) {
        store(email, "PagePilot password reset", link);
    }

    public synchronized AuthDtos.MailboxMessage find(String email) {
        purgeExpired();
        StoredMessage message = messages.get(normalize(email));
        return message == null ? null
                : new AuthDtos.MailboxMessage(message.subject(), message.link(), message.expiresAt());
    }

    private void store(String email, String subject, String link) {
        purgeExpired();
        String key = normalize(email);
        messages.remove(key);
        while (messages.size() >= MAX_MESSAGES) {
            messages.remove(messages.keySet().iterator().next());
        }
        messages.put(key, new StoredMessage(subject, link, clock.instant().plus(RETENTION)));
    }

    private void purgeExpired() {
        Instant now = clock.instant();
        messages.entrySet().removeIf(entry -> !entry.getValue().expiresAt().isAfter(now));
    }

    private static String normalize(String email) {
        return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
    }

    private record StoredMessage(String subject, String link, Instant expiresAt) {
    }
}
