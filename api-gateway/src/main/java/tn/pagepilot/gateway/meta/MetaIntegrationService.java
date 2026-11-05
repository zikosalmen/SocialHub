package tn.pagepilot.gateway.meta;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.web.util.UriComponentsBuilder;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

@Service
public class MetaIntegrationService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final MetaConnectionRepository repository;
    private final MetaGraphPort graph;
    private final MetaTokenCipher cipher;
    private final MetaProperties properties;
    private final TenantContextResolver tenants;
    private final Clock clock;
    private final String configuredScopes;

    public MetaIntegrationService(MetaConnectionRepository repository, MetaGraphPort graph,
            MetaTokenCipher cipher, MetaProperties properties, TenantContextResolver tenants, Clock clock,
            @Value("${pagepilot.meta.oauth-scopes:pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_posts,pages_manage_engagement,pages_manage_metadata,pages_messaging}") String configuredScopes) {
        this.repository = repository;
        this.graph = graph;
        this.cipher = cipher;
        this.properties = properties;
        this.tenants = tenants;
        this.clock = clock;
        this.configuredScopes = validateScopes(configuredScopes);
    }

    public MetaDtos.OAuthStart start(Jwt jwt) {
        var tenant = tenants.requireManager(jwt);
        if (properties.appId() == null || properties.appId().isBlank()
                || properties.appSecret() == null || properties.appSecret().isBlank()) {
            throw new MetaFlowException(HttpStatus.SERVICE_UNAVAILABLE, "Meta OAuth is not configured");
        }
        Instant expiresAt = clock.instant().plus(Duration.ofMinutes(10));
        String state = randomToken();
        repository.saveState(hash(state), tenant.tenantId(), tenant.userId(), expiresAt);
        String url = UriComponentsBuilder.fromUriString(properties.authorizationUrl())
                .queryParam("client_id", properties.appId())
                .queryParam("redirect_uri", properties.oauthCallbackUrl())
                .queryParam("response_type", "code")
                .queryParam("scope", configuredScopes)
                .queryParam("state", state)
                .build().encode().toUriString();
        return new MetaDtos.OAuthStart(url, expiresAt);
    }

    public MetaDtos.OAuthPending callback(String code, String state) {
        if (code == null || code.isBlank() || code.length() > 2048 || state == null
                || !state.matches("[A-Za-z0-9_-]{32,128}")) {
            throw new MetaFlowException(HttpStatus.BAD_REQUEST, "The Meta authorization response is invalid");
        }
        Instant now = clock.instant();
        MetaConnectionRepository.OAuthIdentity identity = repository.consumeState(hash(state), now);
        MetaGraphPort.AccessGrant shortLivedGrant = graph.exchangeAuthorizationCode(code);
        MetaGraphPort.AccessGrant grant = graph.exchangeForLongLivedUserToken(shortLivedGrant.accessToken());
        List<MetaGraphPort.PageAccess> pages = graph.listPages(grant.accessToken());
        UUID flowId = repository.createPending(identity.tenantId(), identity.userId(),
                cipher.encrypt(grant.accessToken()), now);
        return new MetaDtos.OAuthPending(flowId, pages.stream()
                .map(page -> new MetaDtos.PageChoice(page.pageId(), page.name())).toList(), now.plusSeconds(600));
    }

    public MetaDtos.ConnectedPage selectPage(Jwt jwt, UUID flowId, String pageId) {
        var tenant = tenants.requireManager(jwt);
        MetaConnectionRepository.PendingOAuth pending = repository.pending(flowId,
                tenant.tenantId(), tenant.userId(), clock.instant());
        String userToken = cipher.decrypt(pending.encryptedUserToken());
        MetaGraphPort.PageAccess selected = graph.listPages(userToken).stream()
                .filter(page -> page.pageId().equals(pageId)).findFirst()
                .orElseThrow(() -> new MetaFlowException(HttpStatus.FORBIDDEN,
                        "The selected Page is not available to this Meta account"));
        Instant now = clock.instant();
        repository.connectPage(tenant.tenantId(), tenant.userId(), selected,
                cipher.encrypt(selected.accessToken()), now);
        return new MetaDtos.ConnectedPage(selected.pageId(), selected.name(), now, true);
    }

    public MetaDtos.ConnectedPages pages(Jwt jwt) {
        var tenant = tenants.require(jwt);
        return new MetaDtos.ConnectedPages(repository.pages(tenant.tenantId()));
    }

    public void disconnect(Jwt jwt, String pageId) {
        var tenant = tenants.requireManager(jwt);
        repository.disconnectPage(tenant.tenantId(), pageId);
    }

    public MetaDtos.ActionResponse publishPost(Jwt jwt, String pageId, String text) {
        var tenant = tenants.requireManager(jwt);
        MetaConnectionRepository.PageToken page = repository.pageToken(tenant.tenantId(), pageId);
        String externalId = graph.publishPost(page.pageId(), cipher.decrypt(page.encryptedToken()), text);
        return new MetaDtos.ActionResponse("PUBLISHED", externalId);
    }

    public MetaDtos.ActionResponse reply(Jwt jwt, UUID eventId, String text) {
        var tenant = tenants.requireManager(jwt);
        Instant now = clock.instant();
        MetaConnectionRepository.ReplyTarget event = repository.claimReply(tenant.tenantId(), eventId, now);
        try {
            String token = cipher.decrypt(event.encryptedPageToken());
            String externalId = switch (event.eventType()) {
                case "messenger" -> graph.sendMessage(event.pageId(), token, event.senderId(), text);
                case "comment" -> graph.replyToComment(event.externalItemId(), token, text);
                default -> throw new MetaFlowException(HttpStatus.CONFLICT, "This event cannot receive a reply");
            };
            repository.completeReply(event.id(), externalId, clock.instant());
            return new MetaDtos.ActionResponse("SENT", externalId);
        } catch (RuntimeException failure) {
            repository.releaseReply(event.id());
            throw failure;
        }
    }

    private static String validateScopes(String scopes) {
        if (scopes == null || scopes.length() > 1000) {
            throw new IllegalStateException("META_OAUTH_SCOPES is invalid");
        }
        String normalized = scopes.strip();
        for (String scope : normalized.split(",")) {
            if (!scope.matches("[a-z][a-z0-9_]{1,63}")) {
                throw new IllegalStateException("META_OAUTH_SCOPES contains an invalid permission");
            }
        }
        return normalized;
    }

    private static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hash(String token) {
        try {
            return Base64.getUrlEncoder().withoutPadding().encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }
}
