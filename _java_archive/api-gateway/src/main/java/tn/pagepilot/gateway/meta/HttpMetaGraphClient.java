package tn.pagepilot.gateway.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** HTTP Graph API adapter. The base host is fixed by operator config and redirects are disabled. */
@Component
public final class HttpMetaGraphClient implements MetaGraphPort {
    private static final int MAX_RESPONSE_BYTES = 1_000_000;
    private static final Pattern EXTERNAL_ID = Pattern.compile("[A-Za-z0-9_.:-]{1,128}");
    private final MetaProperties properties;
    private final ObjectMapper json;
    private volatile HttpClient http;

    public HttpMetaGraphClient(MetaProperties properties, ObjectMapper json) {
        this.properties = properties;
        this.json = json;
    }

    @Override
    public AccessGrant exchangeAuthorizationCode(String code) {
        if (code == null || code.isBlank() || code.length() > 2048 || !configured()) {
            throw new MetaApiException("Meta OAuth is not configured or returned an invalid code");
        }
        JsonNode response = request("GET", "oauth/access_token", List.of(
                Map.entry("client_id", properties.appId()),
                Map.entry("client_secret", properties.appSecret()),
                Map.entry("redirect_uri", properties.oauthCallbackUrl()),
                Map.entry("code", code)), null, null);
        String token = text(response, "access_token");
        if (token == null || token.isBlank() || token.length() > 4096) {
            throw new MetaApiException("Meta OAuth did not return an access token");
        }
        long expiresIn = response.path("expires_in").asLong(0);
        Instant expiry = expiresIn > 0 ? Instant.now().plusSeconds(Math.min(expiresIn, 60L * 60 * 24 * 365)) : null;
        return new AccessGrant(token, expiry);
    }

    @Override
    public AccessGrant exchangeForLongLivedUserToken(String shortLivedUserToken) {
        if (shortLivedUserToken == null || shortLivedUserToken.isBlank()
                || shortLivedUserToken.length() > 4096 || !configured()) {
            throw new MetaApiException("Meta OAuth could not extend the user token");
        }
        JsonNode response = request("GET", "oauth/access_token", List.of(
                Map.entry("grant_type", "fb_exchange_token"),
                Map.entry("client_id", properties.appId()),
                Map.entry("client_secret", properties.appSecret()),
                Map.entry("fb_exchange_token", shortLivedUserToken)), null, null);
        String token = text(response, "access_token");
        if (token == null || token.isBlank() || token.length() > 4096) {
            throw new MetaApiException("Meta OAuth did not return an extended access token");
        }
        long expiresIn = response.path("expires_in").asLong(0);
        Instant expiry = expiresIn > 0 ? Instant.now().plusSeconds(Math.min(expiresIn, 60L * 60 * 24 * 365)) : null;
        return new AccessGrant(token, expiry);
    }

    @Override
    public List<PageAccess> listPages(String userAccessToken) {
        JsonNode response = request("GET", "me/accounts", List.of(
                Map.entry("fields", "id,name,access_token"), Map.entry("limit", "100")), userAccessToken, null);
        JsonNode data = response.path("data");
        if (!data.isArray() || data.size() > 100) {
            throw new MetaApiException("Meta returned an invalid Page list");
        }
        List<PageAccess> pages = new ArrayList<>(data.size());
        for (JsonNode item : data) {
            String pageId = text(item, "id");
            String name = text(item, "name");
            String pageToken = text(item, "access_token");
            if (!validId(pageId) || name == null || name.isBlank() || name.length() > 200
                    || pageToken == null || pageToken.isBlank() || pageToken.length() > 4096) {
                continue;
            }
            pages.add(new PageAccess(pageId, name, pageToken, null));
        }
        return List.copyOf(pages);
    }

    @Override
    public String publishPost(String pageId, String pageAccessToken, String message) {
        requireId(pageId);
        JsonNode result = request("POST", pageId + "/feed", List.of(), pageAccessToken,
                Map.of("message", message));
        String id = text(result, "id");
        if (!validId(id)) {
            throw new MetaApiException("Meta did not return a Page post id");
        }
        return id;
    }

    @Override
    public String sendMessage(String pageId, String pageAccessToken, String recipientId, String message) {
        requireId(pageId);
        requireId(recipientId);
        JsonNode result = request("POST", pageId + "/messages", List.of(), pageAccessToken,
                Map.of("recipient", Map.of("id", recipientId), "messaging_type", "RESPONSE",
                        "message", Map.of("text", message)));
        String id = text(result, "message_id");
        if (id == null || id.isBlank() || id.length() > 200) {
            throw new MetaApiException("Meta did not return a message id");
        }
        return id;
    }

    @Override
    public String replyToComment(String commentId, String pageAccessToken, String message) {
        requireId(commentId);
        JsonNode result = request("POST", commentId + "/comments", List.of(), pageAccessToken,
                Map.of("message", message));
        String id = text(result, "id");
        if (!validId(id)) {
            throw new MetaApiException("Meta did not return a comment reply id");
        }
        return id;
    }

    private JsonNode request(String method, String path, List<Map.Entry<String, String>> query,
            String bearerToken, Object body) {
        try {
            StringBuilder url = new StringBuilder(properties.graphBaseUrl())
                    .append('/').append(properties.graphVersion()).append('/').append(path);
            for (var parameter : query) {
                url.append(url.indexOf("?") < 0 ? '?' : '&')
                        .append(encode(parameter.getKey())).append('=').append(encode(parameter.getValue()));
            }
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url.toString()))
                    .timeout(Duration.ofSeconds(8))
                    .header("Accept", "application/json")
                    .header("User-Agent", "PagePilot-Meta-Adapter/1.0");
            if (bearerToken != null) {
                if (bearerToken.isBlank() || bearerToken.length() > 4096 || containsControl(bearerToken)) {
                    throw new MetaApiException("The Meta access token is invalid");
                }
                builder.header("Authorization", "Bearer " + bearerToken);
            }
            if (body == null) {
                builder.method(method, HttpRequest.BodyPublishers.noBody());
            } else {
                builder.header("Content-Type", "application/json");
                builder.method(method, HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)));
            }
            HttpResponse<java.io.InputStream> response = http().send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
            try (var stream = response.body()) {
                byte[] payload = stream.readNBytes(MAX_RESPONSE_BYTES + 1);
                if (payload.length > MAX_RESPONSE_BYTES || response.statusCode() < 200 || response.statusCode() >= 300) {
                    throw new MetaApiException("The Meta Graph API request failed safely");
                }
                JsonNode parsed = json.readTree(payload);
                if (parsed == null || parsed.isNull() || parsed.has("error")) {
                    throw new MetaApiException("The Meta Graph API returned an error");
                }
                return parsed;
            }
        } catch (MetaApiException expected) {
            throw expected;
        } catch (IOException | InterruptedException | RuntimeException failure) {
            if (failure instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new MetaApiException("The Meta Graph API could not be reached safely");
        }
    }

    private boolean configured() {
        return properties.appId() != null && !properties.appId().isBlank()
                && properties.appSecret() != null && !properties.appSecret().isBlank();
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

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isValueNode() ? null : value.asText();
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static boolean validId(String value) {
        return value != null && EXTERNAL_ID.matcher(value).matches();
    }

    private static void requireId(String value) {
        if (!validId(value)) {
            throw new MetaApiException("A Meta identifier has an invalid format");
        }
    }

    private static boolean containsControl(String value) {
        return value.chars().anyMatch(Character::isISOControl);
    }
}
