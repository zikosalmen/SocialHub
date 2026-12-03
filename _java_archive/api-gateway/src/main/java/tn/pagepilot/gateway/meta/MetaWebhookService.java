package tn.pagepilot.gateway.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.xml.stream.XMLOutputFactory;
import javax.xml.stream.XMLStreamWriter;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.xml.sax.SAXException;
import tn.pagepilot.gateway.meta.MetaConnectionRepository.MetaWebhookEvent;
import tn.pagepilot.gateway.meta.MetaConnectionRepository.PendingWebhook;
import tn.pagepilot.gateway.meta.MetaConnectionRepository;
import tn.pagepilot.xmlcore.SafeXmlValidator;

/** Verifies signed raw payloads, converts supported Meta events to the canonical XML contract, then deduplicates. */
@Service
public class MetaWebhookService {
    public static final int MAX_BODY_BYTES = 1_000_000;
    private static final int MAX_ENTRIES = 100;
    private static final int MAX_EVENTS = 1_000;
    private static final java.util.regex.Pattern EXTERNAL_ID =
            java.util.regex.Pattern.compile("[A-Za-z0-9_.:-]{1,200}");

    private final MetaProperties properties;
    private final MetaConnectionRepository repository;
    private final MetaTokenCipher cipher;
    private final ObjectMapper json;
    private final Clock clock;
    private final byte[] messageSchema;

    public MetaWebhookService(MetaProperties properties, MetaConnectionRepository repository,
            MetaTokenCipher cipher, ObjectMapper json, Clock clock) {
        this.properties = properties;
        this.repository = repository;
        this.cipher = cipher;
        this.json = json;
        this.clock = clock;
        try (var stream = MetaWebhookService.class.getResourceAsStream("/xsd/messages.xsd")) {
            if (stream == null) {
                throw new IllegalStateException("The canonical message schema is missing");
            }
            this.messageSchema = stream.readNBytes(SafeXmlValidator.MAX_XSD_BYTES + 1);
            if (messageSchema.length > SafeXmlValidator.MAX_XSD_BYTES) {
                throw new IllegalStateException("The canonical message schema exceeds its size limit");
            }
        } catch (IOException failure) {
            throw new IllegalStateException("The canonical message schema could not be read", failure);
        }
    }

    public String verifyChallenge(String mode, String suppliedToken, String challenge) {
        if (!"subscribe".equals(mode) || properties.verifyToken() == null || properties.verifyToken().isBlank()
                || suppliedToken == null || !constantTimeEquals(properties.verifyToken(), suppliedToken)
                || challenge == null || !challenge.matches("[A-Za-z0-9_.:-]{1,256}")) {
            throw new MetaFlowException(HttpStatus.FORBIDDEN, "Meta webhook verification failed");
        }
        return challenge;
    }

    public MetaDtos.WebhookQueued enqueue(byte[] body, String signature) {
        if (body == null || body.length == 0 || body.length > MAX_BODY_BYTES) {
            throw new MetaFlowException(HttpStatus.PAYLOAD_TOO_LARGE, "The webhook payload is empty or exceeds 1 MB");
        }
        verifySignature(body, signature);
        final String payload;
        try {
            payload = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(body)).toString();
        } catch (CharacterCodingException malformed) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook JSON payload is invalid");
        }
        UUID deliveryId = repository.enqueueWebhook(cipher.encrypt(payload), clock.instant());
        return new MetaDtos.WebhookQueued(deliveryId, "QUEUED");
    }

    /** Claims at most one durable delivery and processes it outside the request thread. */
    public boolean processNextDelivery() {
        PendingWebhook delivery = repository.claimNextWebhook(clock.instant());
        if (delivery == null) return false;
        try {
            String payload = cipher.decrypt(delivery.encryptedPayload());
            process(payload.getBytes(StandardCharsets.UTF_8));
            repository.completeWebhook(delivery.id(), clock.instant());
        } catch (RuntimeException failure) {
            repository.failWebhook(delivery.id(), delivery.encryptedPayload(), delivery.attempts(), clock.instant());
        }
        return true;
    }

    private MetaDtos.WebhookAccepted process(byte[] body) {
        final JsonNode root;
        try {
            root = json.readTree(body);
        } catch (IOException malformed) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook JSON payload is invalid");
        }
        if (root == null || !"page".equals(text(root, "object"))) {
            return new MetaDtos.WebhookAccepted(0, 0, 1);
        }
        JsonNode entries = root.path("entry");
        if (!entries.isArray() || entries.size() > MAX_ENTRIES) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook entry list is invalid");
        }
        int accepted = 0;
        int duplicates = 0;
        int ignored = 0;
        int seen = 0;
        for (JsonNode entry : entries) {
            String pageId = text(entry, "id");
            if (!validExternalId(pageId)) {
                ignored++;
                continue;
            }
            JsonNode messaging = entry.path("messaging");
            if (messaging.isArray()) {
                for (JsonNode message : messaging) {
                    if (++seen > MAX_EVENTS) {
                        throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook contains too many events");
                    }
                    EventResult result = storeMessage(pageId, message);
                    if (result == EventResult.ACCEPTED) accepted++;
                    else if (result == EventResult.DUPLICATE) duplicates++;
                    else ignored++;
                }
            }
            JsonNode changes = entry.path("changes");
            if (changes.isArray()) {
                for (JsonNode change : changes) {
                    if (++seen > MAX_EVENTS) {
                        throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook contains too many events");
                    }
                    EventResult result = storeComment(pageId, change);
                    if (result == EventResult.ACCEPTED) accepted++;
                    else if (result == EventResult.DUPLICATE) duplicates++;
                    else ignored++;
                }
            }
        }
        return new MetaDtos.WebhookAccepted(accepted, duplicates, ignored);
    }

    private void verifySignature(byte[] body, String signature) {
        String appSecret = properties.appSecret();
        if (appSecret == null || appSecret.isBlank() || signature == null || !signature.startsWith("sha256=")) {
            throw new MetaFlowException(HttpStatus.UNAUTHORIZED, "The webhook signature is invalid");
        }
        String hex = signature.substring("sha256=".length());
        if (!hex.matches("[A-Fa-f0-9]{64}")) {
            throw new MetaFlowException(HttpStatus.UNAUTHORIZED, "The webhook signature is invalid");
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(appSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(body);
            byte[] provided = HexFormat.of().parseHex(hex);
            if (!MessageDigest.isEqual(expected, provided)) {
                throw new MetaFlowException(HttpStatus.UNAUTHORIZED, "The webhook signature is invalid");
            }
        } catch (java.security.GeneralSecurityException | IllegalArgumentException invalid) {
            throw new MetaFlowException(HttpStatus.UNAUTHORIZED, "The webhook signature is invalid");
        }
    }

    private EventResult storeMessage(String pageId, JsonNode event) {
        JsonNode message = event.path("message");
        String senderId = text(event.path("sender"), "id");
        String recipientId = text(event.path("recipient"), "id");
        String itemId = text(message, "mid");
        String body = text(message, "text");
        if (message.path("is_echo").asBoolean(false) || pageId.equals(senderId)
                || !pageId.equals(recipientId) || !validExternalId(senderId) || !validExternalId(itemId)
                || !validMessage(body)) {
            return EventResult.IGNORED;
        }
        long occurredMillis = event.path("timestamp").asLong(0);
        if (occurredMillis <= 0) return EventResult.IGNORED;
        Instant occurredAt = Instant.ofEpochMilli(occurredMillis);
        return persist(pageId, itemId, senderId, "messenger", body, occurredAt);
    }

    private EventResult storeComment(String pageId, JsonNode change) {
        if (!"feed".equals(text(change, "field"))) return EventResult.IGNORED;
        JsonNode value = change.path("value");
        if (!"comment".equals(text(value, "item")) || !"add".equals(text(value, "verb"))) {
            return EventResult.IGNORED;
        }
        String itemId = text(value, "comment_id");
        String senderId = text(value.path("from"), "id");
        String body = text(value, "message");
        if (pageId.equals(senderId) || !validExternalId(itemId) || !validExternalId(senderId)
                || !validMessage(body)) {
            return EventResult.IGNORED;
        }
        long seconds = value.path("created_time").asLong(0);
        if (seconds <= 0) return EventResult.IGNORED;
        Instant occurredAt = Instant.ofEpochSecond(seconds);
        return persist(pageId, itemId, senderId, "comment", body, occurredAt);
    }

    private EventResult persist(String pageId, String itemId, String senderId, String type, String body, Instant occurredAt) {
        UUID tenantId = repository.tenantForPage(pageId);
        if (tenantId == null) return EventResult.IGNORED;
        String eventKey = pageId + ":" + type + ":" + itemId;
        UUID eventId = UUID.nameUUIDFromBytes(eventKey.getBytes(StandardCharsets.UTF_8));
        Instant replyExpiresAt = "messenger".equals(type) ? occurredAt.plus(Duration.ofHours(24)) : null;
        String xml = canonicalXml(eventId, tenantId, pageId, itemId, senderId, type, body, occurredAt, replyExpiresAt);
        try {
            SafeXmlValidator.validate(xml.getBytes(StandardCharsets.UTF_8), messageSchema);
        } catch (IOException | SAXException invalidContractMessage) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook event does not match the canonical message contract");
        }
        MetaWebhookEvent stored = new MetaWebhookEvent(eventId, tenantId, pageId, eventKey, itemId, senderId,
                type, body, xml, occurredAt, replyExpiresAt, clock.instant());
        return repository.insertEvent(stored) ? EventResult.ACCEPTED : EventResult.DUPLICATE;
    }

    private static String canonicalXml(UUID eventId, UUID tenantId, String pageId, String itemId, String senderId,
            String type, String body, Instant occurredAt, Instant replyExpiresAt) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            XMLStreamWriter writer = XMLOutputFactory.newDefaultFactory().createXMLStreamWriter(out, "UTF-8");
            writer.writeStartDocument("UTF-8", "1.0");
            writer.writeStartElement("canonicalMessage");
            writer.writeDefaultNamespace("urn:pagepilot:messages:v1");
            element(writer, "eventId", eventId.toString());
            element(writer, "tenantId", tenantId.toString());
            element(writer, "pageId", pageId);
            element(writer, "externalMessageId", itemId);
            element(writer, "senderId", senderId);
            element(writer, "eventType", type);
            element(writer, "body", body);
            element(writer, "occurredAt", occurredAt.toString());
            if (replyExpiresAt != null) element(writer, "replyWindowExpiresAt", replyExpiresAt.toString());
            writer.writeEndElement();
            writer.writeEndDocument();
            writer.close();
            return out.toString(StandardCharsets.UTF_8);
        } catch (Exception invalidXml) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The webhook event could not be normalized safely");
        }
    }

    private static void element(XMLStreamWriter writer, String name, String value) throws Exception {
        writer.writeStartElement(name);
        writer.writeCharacters(value);
        writer.writeEndElement();
    }

    private static boolean validMessage(String value) {
        return value != null && !value.isBlank() && value.length() <= 8000
                && value.codePoints().allMatch(code -> code == 0x9 || code == 0xA || code == 0xD
                        || code >= 0x20 && code <= 0xD7FF || code >= 0xE000 && code <= 0xFFFD
                        || code >= 0x10000 && code <= 0x10FFFF);
    }

    private static boolean validExternalId(String value) {
        return value != null && EXTERNAL_ID.matcher(value).matches();
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isValueNode() ? null : value.asText();
    }

    private static boolean constantTimeEquals(String first, String second) {
        return MessageDigest.isEqual(first.getBytes(StandardCharsets.UTF_8), second.getBytes(StandardCharsets.UTF_8));
    }

    private enum EventResult { ACCEPTED, DUPLICATE, IGNORED }
}
