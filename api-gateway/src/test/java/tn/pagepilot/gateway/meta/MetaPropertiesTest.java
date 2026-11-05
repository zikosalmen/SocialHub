package tn.pagepilot.gateway.meta;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class MetaPropertiesTest {
    @Test
    void localMockUrlsAreAcceptedOnlyUnderTheLocalProfile() {
        MockEnvironment local = new MockEnvironment();
        local.setActiveProfiles("local");
        MetaProperties localProperties = properties(
                "http://127.0.0.1:8090", "http://127.0.0.1:8090/oauth/authorize",
                "http://127.0.0.1:8080/api/meta/oauth/callback");
        localProperties.setEnvironment(local);
        assertThatCode(localProperties::afterPropertiesSet).doesNotThrowAnyException();

        MockEnvironment production = new MockEnvironment();
        MetaProperties productionProperties = properties(
                "http://127.0.0.1:8090", "http://127.0.0.1:8090/oauth/authorize",
                "http://127.0.0.1:8080/api/meta/oauth/callback");
        productionProperties.setEnvironment(production);
        assertThatThrownBy(productionProperties::afterPropertiesSet)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("META_GRAPH_BASE_URL");
    }

    @Test
    void productionUrlsRequireMetaGraphHttpsAndAnHttpsCallback() {
        MockEnvironment production = new MockEnvironment();
        MetaProperties valid = properties("https://graph.facebook.com",
                "https://www.facebook.com/v27.0/dialog/oauth",
                "https://pages.example.test/api/meta/oauth/callback");
        valid.setEnvironment(production);
        assertThatCode(valid::afterPropertiesSet).doesNotThrowAnyException();

        MetaProperties invalidCallback = properties("https://graph.facebook.com",
                "https://www.facebook.com/v27.0/dialog/oauth",
                "http://pages.example.test/api/meta/oauth/callback");
        invalidCallback.setEnvironment(production);
        assertThatThrownBy(invalidCallback::afterPropertiesSet)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("META_OAUTH_CALLBACK_URL");
    }

    private static MetaProperties properties(String graphBase, String authorizationUrl, String callbackUrl) {
        return new MetaProperties("v27.0", graphBase, authorizationUrl, "app-id", "app-secret",
                "verify-token", "", callbackUrl);
    }
}
