package tn.pagepilot.gateway.meta;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class MetaConnectionRepository {
    private final JdbcTemplate jdbc;

    public MetaConnectionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void saveState(String hash, UUID tenantId, UUID userId, Instant expiresAt) {
        jdbc.update("DELETE FROM meta_oauth_states WHERE expires_at <= ? OR consumed_at IS NOT NULL",
                Timestamp.from(Instant.now()));
        jdbc.update("DELETE FROM meta_oauth_pending WHERE expires_at <= ?", Timestamp.from(Instant.now()));
        jdbc.update("INSERT INTO meta_oauth_states (state_hash, tenant_id, user_id, expires_at) VALUES (?, ?, ?, ?)",
                hash, tenantId, userId, Timestamp.from(expiresAt));
    }

    @Transactional
    public OAuthIdentity consumeState(String hash, Instant now) {
        List<OAuthIdentity> rows = jdbc.query("""
                SELECT tenant_id, user_id, expires_at FROM meta_oauth_states
                WHERE state_hash = ? AND consumed_at IS NULL
                """, (rs, index) -> new OAuthIdentity(
                rs.getObject("tenant_id", UUID.class), rs.getObject("user_id", UUID.class),
                toInstant(rs.getTimestamp("expires_at"))), hash);
        if (rows.isEmpty() || !rows.getFirst().expiresAt().isAfter(now)) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The Meta authorization state is invalid or expired");
        }
        int consumed = jdbc.update("""
                UPDATE meta_oauth_states SET consumed_at = ?
                WHERE state_hash = ? AND consumed_at IS NULL AND expires_at > ?
                """, Timestamp.from(now), hash, Timestamp.from(now));
        if (consumed != 1) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The Meta authorization state is invalid or expired");
        }
        return rows.getFirst();
    }

    public UUID createPending(UUID tenantId, UUID userId, String encryptedUserToken, Instant now) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO meta_oauth_pending (id, tenant_id, user_id, encrypted_user_token, expires_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, id, tenantId, userId, encryptedUserToken,
                Timestamp.from(now.plusSeconds(600)), Timestamp.from(now));
        return id;
    }

    public PendingOAuth pending(UUID id, UUID tenantId, UUID userId, Instant now) {
        List<PendingOAuth> rows = jdbc.query("""
                SELECT id, tenant_id, user_id, encrypted_user_token, expires_at
                FROM meta_oauth_pending WHERE id = ? AND tenant_id = ? AND user_id = ? AND expires_at > ?
                """, (rs, index) -> new PendingOAuth(
                rs.getObject("id", UUID.class), rs.getObject("tenant_id", UUID.class),
                rs.getObject("user_id", UUID.class), rs.getString("encrypted_user_token"),
                toInstant(rs.getTimestamp("expires_at"))), id, tenantId, userId, Timestamp.from(now));
        if (rows.isEmpty()) {
            throw new MetaFlowException(HttpStatus.NOT_FOUND, "The Meta page selection has expired");
        }
        return rows.getFirst();
    }

    @Transactional
    public void connectPage(UUID tenantId, UUID userId, MetaGraphPort.PageAccess page,
            String encryptedPageToken, Instant now) {
        List<UUID> existing = jdbc.query("SELECT tenant_id FROM meta_pages WHERE external_page_id = ?",
                (rs, index) -> rs.getObject(1, UUID.class), page.pageId());
        if (!existing.isEmpty() && !existing.getFirst().equals(tenantId)) {
            throw new MetaFlowException(HttpStatus.CONFLICT, "This Facebook Page is already connected to another workspace");
        }
        if (existing.isEmpty()) {
            jdbc.update("""
                    INSERT INTO meta_pages (id, tenant_id, external_page_id, page_name, encrypted_page_token,
                        token_expires_at, connected_by, connected_at, enabled)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                    """, UUID.randomUUID(), tenantId, page.pageId(), page.name(), encryptedPageToken,
                    page.expiresAt() == null ? null : Timestamp.from(page.expiresAt()), userId, Timestamp.from(now));
        } else {
            jdbc.update("""
                    UPDATE meta_pages SET page_name = ?, encrypted_page_token = ?, token_expires_at = ?,
                        connected_by = ?, connected_at = ?, enabled = TRUE WHERE tenant_id = ? AND external_page_id = ?
                    """, page.name(), encryptedPageToken,
                    page.expiresAt() == null ? null : Timestamp.from(page.expiresAt()), userId,
                    Timestamp.from(now), tenantId, page.pageId());
        }
        jdbc.update("DELETE FROM meta_oauth_pending WHERE tenant_id = ? AND user_id = ?", tenantId, userId);
    }

    public List<MetaDtos.ConnectedPage> pages(UUID tenantId) {
        return jdbc.query("""
                SELECT external_page_id, page_name, connected_at, enabled
                FROM meta_pages WHERE tenant_id = ? ORDER BY connected_at DESC
                """, (rs, index) -> new MetaDtos.ConnectedPage(
                rs.getString("external_page_id"), rs.getString("page_name"),
                toInstant(rs.getTimestamp("connected_at")), rs.getBoolean("enabled")), tenantId);
    }

    public void disconnectPage(UUID tenantId, String externalPageId) {
        jdbc.update("DELETE FROM meta_pages WHERE tenant_id = ? AND external_page_id = ?", tenantId, externalPageId);
    }

    public PageToken pageToken(UUID tenantId, String externalPageId) {
        List<PageToken> rows = jdbc.query("""
                SELECT external_page_id, encrypted_page_token, page_name
                FROM meta_pages WHERE tenant_id = ? AND external_page_id = ? AND enabled = TRUE
                """, (rs, index) -> new PageToken(
                rs.getString("external_page_id"), rs.getString("encrypted_page_token"), rs.getString("page_name")),
                tenantId, externalPageId);
        if (rows.isEmpty()) {
            throw new MetaFlowException(HttpStatus.NOT_FOUND, "The Facebook Page is not connected to this workspace");
        }
        return rows.getFirst();
    }

    public UUID tenantForPage(String externalPageId) {
        List<UUID> rows = jdbc.query("SELECT tenant_id FROM meta_pages WHERE external_page_id = ? AND enabled = TRUE",
                (rs, index) -> rs.getObject(1, UUID.class), externalPageId);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    public UUID enqueueWebhook(String encryptedPayload, Instant receivedAt) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO meta_webhook_deliveries (id, encrypted_payload, status, attempts, received_at)
                VALUES (?, ?, 'PENDING', 0, ?)
                """, id, encryptedPayload, Timestamp.from(receivedAt));
        return id;
    }

    @Transactional
    public PendingWebhook claimNextWebhook(Instant now) {
        Instant staleBefore = now.minusSeconds(120);
        List<PendingWebhook> pending = jdbc.query("""
                SELECT id, encrypted_payload, attempts FROM meta_webhook_deliveries
                WHERE status = 'PENDING' OR (status = 'PROCESSING' AND claimed_at <= ?)
                ORDER BY received_at LIMIT 1
                """, (rs, index) -> new PendingWebhook(rs.getObject("id", UUID.class),
                rs.getString("encrypted_payload"), rs.getInt("attempts")), Timestamp.from(staleBefore));
        if (pending.isEmpty()) return null;
        PendingWebhook delivery = pending.getFirst();
        int claimed = jdbc.update("""
                UPDATE meta_webhook_deliveries SET status = 'PROCESSING', claimed_at = ?, attempts = attempts + 1
                WHERE id = ? AND (status = 'PENDING' OR (status = 'PROCESSING' AND claimed_at <= ?))
                """, Timestamp.from(now), delivery.id(), Timestamp.from(staleBefore));
        return claimed == 1 ? new PendingWebhook(delivery.id(), delivery.encryptedPayload(), delivery.attempts() + 1) : null;
    }

    public void completeWebhook(UUID id, Instant now) {
        jdbc.update("""
                UPDATE meta_webhook_deliveries SET status = 'PROCESSED', encrypted_payload = NULL,
                    processed_at = ?, claimed_at = NULL, last_error = NULL
                WHERE id = ? AND status = 'PROCESSING'
                """, Timestamp.from(now), id);
    }

    public void failWebhook(UUID id, String encryptedPayload, int attempts, Instant now) {
        boolean retry = attempts < 3;
        jdbc.update("""
                UPDATE meta_webhook_deliveries SET status = ?, encrypted_payload = ?, claimed_at = NULL,
                    processed_at = ?, last_error = 'Webhook processing failed'
                WHERE id = ? AND status = 'PROCESSING'
                """, retry ? "PENDING" : "FAILED", retry ? encryptedPayload : null,
                retry ? null : Timestamp.from(now), id);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean insertEvent(MetaWebhookEvent event) {
        String product = jdbc.execute((ConnectionCallback<String>) connection -> connection.getMetaData().getDatabaseProductName());
        String sql = product != null && product.toLowerCase(java.util.Locale.ROOT).contains("postgresql")
                ? """
                  INSERT INTO meta_webhook_events (id, tenant_id, external_page_id, external_event_key,
                    external_item_id, sender_id, event_type, body_text, canonical_xml, occurred_at,
                    reply_window_expires_at, received_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT (external_event_key) DO NOTHING
                  """
                : """
                  INSERT INTO meta_webhook_events (id, tenant_id, external_page_id, external_event_key,
                    external_item_id, sender_id, event_type, body_text, canonical_xml, occurred_at,
                    reply_window_expires_at, received_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  """;
        try {
            return jdbc.update(sql, event.id(), event.tenantId(), event.pageId(), event.externalEventKey(),
                    event.externalItemId(), event.senderId(), event.eventType(), event.body(), event.canonicalXml(),
                    Timestamp.from(event.occurredAt()), timestamp(event.replyWindowExpiresAt()),
                    Timestamp.from(event.receivedAt())) == 1;
        } catch (DuplicateKeyException duplicate) {
            return false;
        }
    }

    @Transactional
    public ReplyTarget claimReply(UUID tenantId, UUID eventId, Instant now) {
        List<ReplyTarget> rows = jdbc.query("""
                SELECT e.id, e.external_page_id, e.external_item_id, e.sender_id, e.event_type,
                    e.reply_window_expires_at, e.reply_sent_at, e.reply_claimed_at, p.encrypted_page_token
                FROM meta_webhook_events e JOIN meta_pages p
                    ON p.tenant_id = e.tenant_id AND p.external_page_id = e.external_page_id AND p.enabled = TRUE
                WHERE e.tenant_id = ? AND e.id = ?
                """, ReplyTarget.MAPPER, tenantId, eventId);
        if (rows.isEmpty()) {
            throw new MetaFlowException(HttpStatus.NOT_FOUND, "The message or comment does not exist in this workspace");
        }
        ReplyTarget event = rows.getFirst();
        if (event.replySentAt() != null) {
            throw new MetaFlowException(HttpStatus.CONFLICT, "A reply has already been sent for this event");
        }
        Instant staleBefore = now.minusSeconds(300);
        if (event.replyClaimedAt() != null && event.replyClaimedAt().isAfter(staleBefore)) {
            throw new MetaFlowException(HttpStatus.CONFLICT, "A reply is already being sent for this event");
        }
        if ("messenger".equals(event.eventType())
                && (event.replyWindowExpiresAt() == null || !event.replyWindowExpiresAt().isAfter(now))) {
            throw new MetaFlowException(HttpStatus.GONE, "The standard Messenger response window has expired");
        }
        int claimed = jdbc.update("""
                UPDATE meta_webhook_events SET reply_claimed_at = ?
                WHERE tenant_id = ? AND id = ? AND reply_sent_at IS NULL
                    AND (reply_claimed_at IS NULL OR reply_claimed_at <= ?)
                """, Timestamp.from(now), tenantId, eventId, Timestamp.from(staleBefore));
        if (claimed != 1) {
            throw new MetaFlowException(HttpStatus.CONFLICT, "A reply is already being sent for this event");
        }
        return event;
    }

    public void completeReply(UUID eventId, String externalId, Instant now) {
        jdbc.update("""
                UPDATE meta_webhook_events SET reply_sent_at = ?, reply_external_id = ?
                WHERE id = ? AND reply_sent_at IS NULL
                """, Timestamp.from(now), externalId, eventId);
    }

    public void releaseReply(UUID eventId) {
        jdbc.update("UPDATE meta_webhook_events SET reply_claimed_at = NULL WHERE id = ? AND reply_sent_at IS NULL", eventId);
    }

    public List<MetaWebhookEvent> findEventsByTenant(UUID tenantId, int limit) {
        int boundedLimit = Math.max(1, Math.min(100, limit));
        return jdbc.query("""
                SELECT id, tenant_id, external_page_id, external_event_key, external_item_id,
                    sender_id, event_type, body_text, canonical_xml, occurred_at,
                    reply_window_expires_at, received_at
                FROM meta_webhook_events
                WHERE tenant_id = ?
                ORDER BY occurred_at DESC
                LIMIT ?
                """, (rs, rowNum) -> new MetaWebhookEvent(
                        rs.getObject("id", UUID.class),
                        rs.getObject("tenant_id", UUID.class),
                        rs.getString("external_page_id"),
                        rs.getString("external_event_key"),
                        rs.getString("external_item_id"),
                        rs.getString("sender_id"),
                        rs.getString("event_type"),
                        rs.getString("body_text"),
                        rs.getString("canonical_xml"),
                        toInstant(rs.getTimestamp("occurred_at")),
                        toInstant(rs.getTimestamp("reply_window_expires_at")),
                        toInstant(rs.getTimestamp("received_at"))),
                tenantId, boundedLimit);
    }

    public MetaWebhookEvent findEventById(UUID tenantId, UUID eventId) {
        List<MetaWebhookEvent> list = jdbc.query("""
                SELECT id, tenant_id, external_page_id, external_event_key, external_item_id,
                    sender_id, event_type, body_text, canonical_xml, occurred_at,
                    reply_window_expires_at, received_at
                FROM meta_webhook_events
                WHERE tenant_id = ? AND id = ?
                """, (rs, rowNum) -> new MetaWebhookEvent(
                        rs.getObject("id", UUID.class),
                        rs.getObject("tenant_id", UUID.class),
                        rs.getString("external_page_id"),
                        rs.getString("external_event_key"),
                        rs.getString("external_item_id"),
                        rs.getString("sender_id"),
                        rs.getString("event_type"),
                        rs.getString("body_text"),
                        rs.getString("canonical_xml"),
                        toInstant(rs.getTimestamp("occurred_at")),
                        toInstant(rs.getTimestamp("reply_window_expires_at")),
                        toInstant(rs.getTimestamp("received_at"))),
                tenantId, eventId);
        return list.isEmpty() ? null : list.getFirst();
    }

    private static Timestamp timestamp(Instant instant) {
        return instant == null ? null : Timestamp.from(instant);
    }

    private static Instant toInstant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    public record OAuthIdentity(UUID tenantId, UUID userId, Instant expiresAt) { }
    public record PendingOAuth(UUID id, UUID tenantId, UUID userId, String encryptedUserToken, Instant expiresAt) { }
    public record PageToken(String pageId, String encryptedToken, String pageName) { }
    public record PendingWebhook(UUID id, String encryptedPayload, int attempts) { }
    public record MetaWebhookEvent(UUID id, UUID tenantId, String pageId, String externalEventKey,
            String externalItemId, String senderId, String eventType, String body, String canonicalXml,
            Instant occurredAt, Instant replyWindowExpiresAt, Instant receivedAt) { }
    public record ReplyTarget(UUID id, String pageId, String externalItemId, String senderId, String eventType,
            Instant replyWindowExpiresAt, Instant replySentAt, Instant replyClaimedAt, String encryptedPageToken) {
        private static final RowMapper<ReplyTarget> MAPPER = (ResultSet rs, int rowNum) -> new ReplyTarget(
                rs.getObject("id", UUID.class), rs.getString("external_page_id"), rs.getString("external_item_id"),
                rs.getString("sender_id"), rs.getString("event_type"), toInstant(rs.getTimestamp("reply_window_expires_at")),
                toInstant(rs.getTimestamp("reply_sent_at")), toInstant(rs.getTimestamp("reply_claimed_at")),
                rs.getString("encrypted_page_token"));
    }
}
