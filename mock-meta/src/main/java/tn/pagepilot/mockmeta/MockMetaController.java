package tn.pagepilot.mockmeta;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

/** Local-only stand-in for the small Meta surface used by PagePilot. */
@RestController
public final class MockMetaController {
    private static final String DEMO_PAGE_ID = "page-demo-001";
    private static final String DEMO_PAGE_TOKEN = "pagepilot-demo-page-token";
    private static final String DEMO_USER_TOKEN = "pagepilot-demo-user-token";
    private static final String DEMO_LONG_LIVED_USER_TOKEN = "pagepilot-demo-long-lived-user-token";
    private final ObjectMapper json;
    private volatile HttpClient http;
    private final String graphVersion;
    private final String appId;
    private final String appSecret;
    private final String webhookVerifyToken;
    private final String oauthCallbackUrl;
    private final URI webhookTarget;

    public MockMetaController(ObjectMapper json,
            @Value("${pagepilot.meta.mock.graph-version:v27.0}") String graphVersion,
            @Value("${pagepilot.meta.mock.app-id:pagepilot-local}") String appId,
            @Value("${pagepilot.meta.mock.app-secret:pagepilot-local-secret}") String appSecret,
            @Value("${pagepilot.meta.mock.webhook-verify-token:pagepilot-local-verify}") String webhookVerifyToken,
            @Value("${pagepilot.meta.mock.oauth-callback-url:http://127.0.0.1:8080/api/meta/oauth/callback}") String oauthCallbackUrl,
            @Value("${pagepilot.meta.mock.webhook-target:http://127.0.0.1:8080/api/meta/webhooks}") String webhookTarget) {
        this.json = json;
        this.graphVersion = graphVersion;
        this.appId = appId;
        this.appSecret = appSecret;
        this.webhookVerifyToken = webhookVerifyToken;
        this.oauthCallbackUrl = oauthCallbackUrl;
        this.webhookTarget = validateLocalGatewayUrl(webhookTarget, "/api/meta/webhooks");
        if (!graphVersion.matches("v[0-9]+\\.[0-9]+")) {
            throw new IllegalStateException("META_GRAPH_VERSION is invalid");
        }
    }

    @GetMapping("/__mock__/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "mode", "local-demo", "graphVersion", graphVersion);
    }

    @GetMapping("/oauth/authorize")
    public ResponseEntity<Void> authorize(@RequestParam("client_id") String clientId,
            @RequestParam("redirect_uri") String redirectUri, @RequestParam("state") String state,
            @RequestParam(name = "response_type", defaultValue = "code") String responseType) {
        if (!appId.equals(clientId) || !oauthCallbackUrl.equals(redirectUri)
                || !"code".equals(responseType) || !state.matches("[A-Za-z0-9_-]{32,128}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local OAuth request");
        }
        URI callback = UriComponentsBuilder.fromUriString(oauthCallbackUrl)
                .queryParam("code", "pagepilot-demo-code")
                .queryParam("state", state)
                .build().encode().toUri();
        return ResponseEntity.status(HttpStatus.FOUND).header(HttpHeaders.LOCATION, callback.toString()).build();
    }

    @GetMapping("/{version}/oauth/access_token")
    public Map<String, Object> exchange(@PathVariable String version,
            @RequestParam("client_id") String clientId, @RequestParam("client_secret") String clientSecret,
            @RequestParam(name = "redirect_uri", required = false) String redirectUri,
            @RequestParam(name = "code", required = false) String code,
            @RequestParam(name = "grant_type", required = false) String grantType,
            @RequestParam(name = "fb_exchange_token", required = false) String shortLivedToken) {
        requireVersion(version);
        if (!appId.equals(clientId) || !secretEquals(appSecret, clientSecret)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local token exchange");
        }
        if ("fb_exchange_token".equals(grantType)) {
            if (!secretEquals(DEMO_USER_TOKEN, shortLivedToken)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local user token exchange");
            }
            return Map.of("access_token", DEMO_LONG_LIVED_USER_TOKEN, "token_type", "bearer", "expires_in", 5184000);
        }
        if (!oauthCallbackUrl.equals(redirectUri) || !"pagepilot-demo-code".equals(code)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local token exchange");
        }
        return Map.of("access_token", DEMO_USER_TOKEN, "token_type", "bearer", "expires_in", 3600);
    }

    @GetMapping("/{version}/me")
    public Map<String, Object> me(
            @PathVariable String version,
            @RequestParam(name = "access_token", required = false) String accessToken,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        requireVersion(version);
        return Map.of("id", DEMO_PAGE_ID, "name", "PagePilot Demo Boutique");
    }

    @GetMapping("/{version}/{pageId}")
    public ResponseEntity<?> getPage(
            @PathVariable String version,
            @PathVariable String pageId,
            @RequestParam(name = "access_token", required = false) String accessToken,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        requireVersion(version);
        if ("invalid-page".equals(pageId) || pageId.startsWith("bad") || "unknown".equals(pageId)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", Map.of(
                            "message", "(#100) Object with ID '" + pageId + "' does not exist, cannot be loaded due to missing permissions, or does not support this operation",
                            "type", "GraphMethodException",
                            "code", 100)));
        }
        return ResponseEntity.ok(Map.of("id", pageId, "name", DEMO_PAGE_ID.equals(pageId) ? "PagePilot Demo Boutique" : "Page " + pageId));
    }

    @GetMapping("/{version}/me/accounts")
    public Map<String, Object> pages(@PathVariable String version,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        requireVersion(version);
        requireBearer(authorization, DEMO_LONG_LIVED_USER_TOKEN);
        return Map.of("data", new Object[] {Map.of("id", DEMO_PAGE_ID, "name", "PagePilot Demo Boutique",
                "access_token", DEMO_PAGE_TOKEN, "tasks", new String[] {"PROFILE_PLUS_MESSAGING", "PROFILE_PLUS_CREATE_CONTENT"})});
    }

    @PostMapping(path = "/{version}/{pageId}/feed", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, String> publishPost(@PathVariable String version, @PathVariable String pageId,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody PublishPost request) {
        requireVersion(version);
        requirePage(pageId, authorization);
        if (request.message() == null || request.message().isBlank() || request.message().length() > 5000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid post text");
        }
        return Map.of("id", DEMO_PAGE_ID + "_post_" + UUID.randomUUID().toString().substring(0, 8));
    }

    @PostMapping(path = "/{version}/{pageId}/messages", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, String> sendMessage(@PathVariable String version, @PathVariable String pageId,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody SendMessage request) {
        requireVersion(version);
        requirePage(pageId, authorization);
        if (request.recipient() == null || request.recipient().id() == null
                || request.message() == null || request.message().text() == null
                || request.message().text().isBlank() || request.message().text().length() > 2000
                || !"RESPONSE".equals(request.messaging_type())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local Messenger response");
        }
        return Map.of("recipient_id", request.recipient().id(), "message_id", "mock-message-" + UUID.randomUUID());
    }

    @PostMapping(path = "/{version}/{commentId}/comments", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, String> replyToComment(@PathVariable String version, @PathVariable String commentId,
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody ReplyComment request) {
        requireVersion(version);
        requireBearer(authorization, DEMO_PAGE_TOKEN);
        if (!commentId.matches("[A-Za-z0-9_.:-]{1,200}") || request.message() == null
                || request.message().isBlank() || request.message().length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid local comment reply");
        }
        return Map.of("id", commentId + "_reply_" + UUID.randomUUID().toString().substring(0, 8));
    }

    @PostMapping(path = "/__mock__/webhooks/{kind}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> deliverWebhook(@PathVariable String kind,
            @Valid @RequestBody WebhookRequest request) {
        byte[] payload = webhookPayload(kind, request.message()).getBytes(StandardCharsets.UTF_8);
        String signature = signature(payload);
        try {
            HttpRequest outbound = HttpRequest.newBuilder(webhookTarget).timeout(Duration.ofSeconds(5))
                    .header("Content-Type", "application/json")
                    .header("X-Hub-Signature-256", signature)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(payload)).build();
            HttpResponse<byte[]> response = http().send(outbound, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The local gateway did not accept the event");
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> result = json.readValue(response.body(), Map.class);
            return ResponseEntity.ok(result);
        } catch (IOException | InterruptedException failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The local gateway webhook could not be reached");
        }
    }

    private String webhookPayload(String kind, String message) {
        long now = Instant.now().toEpochMilli();
        if ("messenger".equals(kind)) {
            return "{\"object\":\"page\",\"entry\":[{\"id\":\"" + DEMO_PAGE_ID
                    + "\",\"time\":" + (now / 1000) + ",\"messaging\":[{\"sender\":{\"id\":\"person-demo-001\"},"
                    + "\"recipient\":{\"id\":\"" + DEMO_PAGE_ID + "\"},\"timestamp\":" + now
                    + ",\"message\":{\"mid\":\"mock-message-" + UUID.randomUUID()
                    + "\",\"text\":" + quoteJson(message) + "}}]}]}";
        }
        if ("comment".equals(kind)) {
            return "{\"object\":\"page\",\"entry\":[{\"id\":\"" + DEMO_PAGE_ID
                    + "\",\"time\":" + (now / 1000) + ",\"changes\":[{\"field\":\"feed\",\"value\":{"
                    + "\"item\":\"comment\",\"verb\":\"add\",\"comment_id\":\"mock-comment-"
                    + UUID.randomUUID() + "\",\"from\":{\"id\":\"person-demo-001\"},\"message\":"
                    + quoteJson(message) + ",\"created_time\":" + (now / 1000) + "}}]}]}";
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose messenger or comment");
    }

    private HttpClient http() {
        HttpClient current = http;
        if (current == null) {
            synchronized (this) {
                current = http;
                if (current == null) {
                    current = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
                            .followRedirects(HttpClient.Redirect.NEVER).build();
                    http = current;
                }
            }
        }
        return current;
    }

    private static String quoteJson(String value) {
        try {
            return new ObjectMapper().writeValueAsString(value);
        } catch (Exception impossible) {
            throw new IllegalArgumentException("The demo event text cannot be encoded", impossible);
        }
    }

    private String signature(byte[] payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(appSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));
        } catch (java.security.GeneralSecurityException impossible) {
            throw new IllegalStateException("HMAC is unavailable", impossible);
        }
    }

    private void requireVersion(String version) {
        if (!graphVersion.equals(version)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    private static void requirePage(String pageId, String authorization) {
        if (!DEMO_PAGE_ID.equals(pageId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        requireBearer(authorization, DEMO_PAGE_TOKEN);
    }

    private static void requireBearer(String value, String expectedToken) {
        if (value == null || !value.startsWith("Bearer ")
                || !secretEquals(expectedToken, value.substring("Bearer ".length()))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid local access token");
        }
    }

    private static boolean secretEquals(String expected, String actual) {
        return actual != null && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                actual.getBytes(StandardCharsets.UTF_8));
    }

    private static URI validateLocalGatewayUrl(String value, String expectedPath) {
        try {
            URI uri = URI.create(value);
            if (!"http".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                    || !(uri.getHost().equalsIgnoreCase("localhost") || uri.getHost().equals("127.0.0.1"))
                    || uri.getPort() != 8080 || !expectedPath.equals(uri.getPath())
                    || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null) {
                throw new IllegalArgumentException("Only the local PagePilot gateway callback is allowed");
            }
            return uri;
        } catch (RuntimeException invalid) {
            throw new IllegalStateException("META_WEBHOOK_TARGET must point to the local gateway webhook", invalid);
        }
    }

    public record PublishPost(@NotBlank @Size(max = 5000) String message) { }
    public record SendMessage(Recipient recipient, String messaging_type, Message message) { }
    public record Recipient(String id) { }
    public record Message(String text) { }
    public record ReplyComment(@NotBlank @Size(max = 2000) String message) { }
    public record WebhookRequest(@NotBlank @Size(max = 8000) String message) { }
}
