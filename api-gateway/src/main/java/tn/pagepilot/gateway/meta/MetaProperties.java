package tn.pagepilot.gateway.meta;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.EnvironmentAware;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
public final class MetaProperties implements EnvironmentAware, InitializingBean {
    private final String graphVersion;
    private final String graphBaseUrl;
    private final String authorizationUrl;
    private final String appId;
    private final String appSecret;
    private final String verifyToken;
    private final String tokenEncryptionKeyBase64;
    private final String oauthCallbackUrl;
    private Environment environment;

    public MetaProperties(
            @Value("${pagepilot.meta.graph-version:v27.0}") String graphVersion,
            @Value("${pagepilot.meta.graph-base-url:https://graph.facebook.com}") String graphBaseUrl,
            @Value("${pagepilot.meta.authorization-url:https://www.facebook.com/v27.0/dialog/oauth}") String authorizationUrl,
            @Value("${pagepilot.meta.app-id:}") String appId,
            @Value("${pagepilot.meta.app-secret:}") String appSecret,
            @Value("${pagepilot.meta.verify-token:}") String verifyToken,
            @Value("${pagepilot.meta.token-encryption-key-base64:}") String tokenEncryptionKeyBase64,
            @Value("${pagepilot.meta.oauth-callback-url:http://localhost:8080/api/meta/oauth/callback}") String oauthCallbackUrl) {
        this.graphVersion = graphVersion;
        this.graphBaseUrl = graphBaseUrl;
        this.authorizationUrl = authorizationUrl;
        this.appId = appId;
        this.appSecret = appSecret;
        this.verifyToken = verifyToken;
        this.tokenEncryptionKeyBase64 = tokenEncryptionKeyBase64;
        this.oauthCallbackUrl = oauthCallbackUrl;
    }

    @Override
    public void setEnvironment(Environment environment) {
        this.environment = environment;
    }

    @Override
    public void afterPropertiesSet() {
        boolean localProfile = environment != null && environment.matchesProfiles("local");
        if (!graphVersion.matches("v[0-9]+\\.[0-9]+")) {
            throw new IllegalStateException("META_GRAPH_VERSION must use the form vNN.N");
        }
        validateGraphBaseUrl(graphBaseUrl, localProfile);
        validateAuthorizationUrl(authorizationUrl, localProfile);
        validateCallbackUrl(oauthCallbackUrl, localProfile);
    }

    private static void validateGraphBaseUrl(String value, boolean localProfile) {
        try {
            var uri = java.net.URI.create(value);
            String host = uri.getHost();
            boolean official = "https".equalsIgnoreCase(uri.getScheme())
                    && "graph.facebook.com".equalsIgnoreCase(host);
            boolean local = localProfile && "http".equalsIgnoreCase(uri.getScheme()) && host != null
                    && (host.equalsIgnoreCase("localhost") || host.equals("127.0.0.1"))
                    && (uri.getPort() == 8090 || uri.getPort() == 80);
            if ((!official && !local) || uri.getUserInfo() != null || uri.getQuery() != null
                    || uri.getFragment() != null || uri.getPath() != null && !uri.getPath().isEmpty()
                    && !uri.getPath().equals("/")) {
                throw new IllegalArgumentException("invalid Graph API base URL");
            }
        } catch (RuntimeException invalid) {
            throw new IllegalStateException("META_GRAPH_BASE_URL must be the Meta Graph API host or a local mock host", invalid);
        }
    }

    private static void validateAuthorizationUrl(String value, boolean localProfile) {
        try {
            var uri = java.net.URI.create(value);
            boolean official = "https".equalsIgnoreCase(uri.getScheme())
                    && "www.facebook.com".equalsIgnoreCase(uri.getHost())
                    && uri.getPath() != null && uri.getPath().matches("/v[0-9]+\\.[0-9]+/dialog/oauth");
            boolean local = localProfile && "http".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && ("localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost()))
                    && uri.getPort() == 8090 && "/oauth/authorize".equals(uri.getPath());
            if ((!official && !local) || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null) {
                throw new IllegalArgumentException("invalid OAuth authorization URL");
            }
        } catch (RuntimeException invalid) {
            throw new IllegalStateException("META_AUTHORIZATION_URL must point to Meta OAuth or the local mock", invalid);
        }
    }

    private static void validateCallbackUrl(String value, boolean localProfile) {
        try {
            var uri = java.net.URI.create(value);
            boolean production = "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && (uri.getPort() == -1 || uri.getPort() == 443);
            boolean local = localProfile && "http".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && ("localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost()))
                    && uri.getPort() == 8080;
            if ((!production && !local) || !"/api/meta/oauth/callback".equals(uri.getPath())
                    || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null) {
                throw new IllegalArgumentException("invalid OAuth callback URL");
            }
        } catch (RuntimeException invalid) {
            throw new IllegalStateException("META_OAUTH_CALLBACK_URL must be HTTPS or the local gateway callback", invalid);
        }
    }

    public String graphVersion() { return graphVersion; }
    public String graphBaseUrl() { return graphBaseUrl.replaceAll("/$", ""); }
    public String authorizationUrl() { return authorizationUrl; }
    public String appId() { return appId; }
    public String appSecret() { return appSecret; }
    public String verifyToken() { return verifyToken; }
    public String tokenEncryptionKeyBase64() { return tokenEncryptionKeyBase64; }
    public String oauthCallbackUrl() { return oauthCallbackUrl; }
}
