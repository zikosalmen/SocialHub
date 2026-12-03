package tn.pagepilot.gateway.meta;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.util.UriComponentsBuilder;
import tn.pagepilot.gateway.auth.AuthDtos;
import tn.pagepilot.gateway.auth.LocalEmailOutbox;

@SpringBootTest
@AutoConfigureMockMvc
class MetaIntegrationSecurityTest {
    private static final Pattern TOKEN = Pattern.compile("[?&]token=([A-Za-z0-9_-]{32,128})");
    private static final String PAGE_ID = "page-demo-001";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired LocalEmailOutbox outbox;

    @MockBean MetaGraphPort graph;

    @Test
    void oauthWebhookDeduplicationRepliesAndPostPublishingWorkOnTheMockContract() throws Exception {
        when(graph.exchangeAuthorizationCode("demo-code"))
                .thenReturn(new MetaGraphPort.AccessGrant("short-user-token", Instant.now().plusSeconds(3600)));
        when(graph.exchangeForLongLivedUserToken("short-user-token"))
                .thenReturn(new MetaGraphPort.AccessGrant("long-user-token", Instant.now().plusSeconds(5_184_000)));
        when(graph.listPages("long-user-token"))
                .thenReturn(List.of(new MetaGraphPort.PageAccess(PAGE_ID, "Demo Boutique", "secret-page-token", null)));
        when(graph.publishPost(anyString(), anyString(), anyString())).thenReturn("mock-post-001");
        when(graph.sendMessage(anyString(), anyString(), anyString(), anyString())).thenReturn("mock-message-001");

        Csrf csrf = csrf();
        Session owner = registerVerifyLogin("meta-owner-" + UUID.randomUUID() + "@example.test", csrf);
        Session stranger = registerVerifyLogin("meta-stranger-" + UUID.randomUUID() + "@example.test", csrf);

        mvc.perform(get("/api/meta/webhooks")
                        .param("hub.mode", "subscribe")
                        .param("hub.verify_token", "pagepilot-local-verify")
                        .param("hub.challenge", "challenge-001"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .string("challenge-001"));

        MvcResult start = mvc.perform(post("/api/meta/oauth/start")
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isOk()).andReturn();
        String authorizationUrl = json.readTree(start.getResponse().getContentAsString())
                .get("authorizationUrl").asText();
        String state = UriComponentsBuilder.fromUriString(authorizationUrl).build()
                .getQueryParams().getFirst("state");
        assertThat(state).isNotBlank();

        MvcResult callback = mvc.perform(get("/api/meta/oauth/callback")
                        .param("code", "demo-code").param("state", state))
                .andExpect(status().isOk()).andReturn();
        var pending = json.readTree(callback.getResponse().getContentAsString());
        String flowId = pending.get("flowId").asText();
        assertThat(pending.get("pages").get(0).get("pageId").asText()).isEqualTo(PAGE_ID);
        mvc.perform(get("/api/meta/oauth/callback").param("code", "demo-code").param("state", state))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/meta/oauth/{flowId}/select", flowId)
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new MetaDtos.SelectPageRequest(PAGE_ID))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pageId").value(PAGE_ID));

        String encryptedToken = jdbc.queryForObject(
                "SELECT encrypted_page_token FROM meta_pages WHERE external_page_id = ?", String.class, PAGE_ID);
        assertThat(encryptedToken).isNotEqualTo("secret-page-token").doesNotContain("secret-page-token");
        verify(graph).exchangeForLongLivedUserToken("short-user-token");

        byte[] payload = messagePayload("mid-meta-test-001", Instant.now().toEpochMilli());
        String signature = signature(payload, "pagepilot-local-secret");
        mvc.perform(post("/api/meta/webhooks")
                        .header("X-Hub-Signature-256", "sha256=" + "0".repeat(64))
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/meta/webhooks")
                        .header("X-Hub-Signature-256", signature)
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("QUEUED"));
        awaitStoredEvent("mid-meta-test-001");

        mvc.perform(post("/api/meta/webhooks")
                        .header("X-Hub-Signature-256", signature)
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk());
        awaitProcessedDeliveries(2);
        Integer eventCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM meta_webhook_events WHERE external_item_id = ?", Integer.class,
                "mid-meta-test-001");
        assertThat(eventCount).isEqualTo(1);
        String canonicalXml = jdbc.queryForObject(
                "SELECT canonical_xml FROM meta_webhook_events WHERE external_item_id = ?", String.class,
                "mid-meta-test-001");
        assertThat(canonicalXml).contains("urn:pagepilot:messages:v1", "Do you have mint tea?");

        UUID eventId = jdbc.queryForObject(
                "SELECT id FROM meta_webhook_events WHERE external_item_id = ?", UUID.class, "mid-meta-test-001");
        mvc.perform(post("/api/meta/events/{eventId}/reply", eventId)
                        .cookie(stranger.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new MetaDtos.ReplyRequest("Cross-tenant attempt"))))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/meta/events/{eventId}/reply", eventId)
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new MetaDtos.ReplyRequest("Yes, we do."))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SENT"));
        verify(graph).sendMessage(PAGE_ID, "secret-page-token", "person-demo-001", "Yes, we do.");

        mvc.perform(post("/api/meta/pages/{pageId}/posts", PAGE_ID)
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new MetaDtos.PublishRequest("Tea for the afternoon"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.externalId").value("mock-post-001"));
        verify(graph).publishPost(PAGE_ID, "secret-page-token", "Tea for the afternoon");

        String expiredItemId = "mid-expired-meta-test";
        byte[] expiredPayload = messagePayload(expiredItemId, Instant.now().minus(Duration.ofHours(25)).toEpochMilli());
        mvc.perform(post("/api/meta/webhooks")
                        .header("X-Hub-Signature-256", signature(expiredPayload, "pagepilot-local-secret"))
                        .contentType(MediaType.APPLICATION_JSON).content(expiredPayload))
                .andExpect(status().isOk());
        awaitStoredEvent(expiredItemId);
        UUID expiredEventId = jdbc.queryForObject(
                "SELECT id FROM meta_webhook_events WHERE external_item_id = ?", UUID.class, expiredItemId);
        mvc.perform(post("/api/meta/events/{eventId}/reply", expiredEventId)
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new MetaDtos.ReplyRequest("Too late"))))
                .andExpect(status().isGone());
    }

    private void awaitStoredEvent(String itemId) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM meta_webhook_events WHERE external_item_id = ?", Integer.class, itemId);
            if (count != null && count == 1) return;
            Thread.sleep(20);
        }
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM meta_webhook_events WHERE external_item_id = ?", Integer.class, itemId)).isEqualTo(1);
    }

    private void awaitProcessedDeliveries(int expected) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < deadline) {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM meta_webhook_deliveries WHERE status = 'PROCESSED'", Integer.class);
            if (count != null && count >= expected) return;
            Thread.sleep(20);
        }
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM meta_webhook_deliveries WHERE status = 'PROCESSED'", Integer.class))
                .isGreaterThanOrEqualTo(expected);
    }

    private byte[] messagePayload(String messageId, long timestamp) {
        return ("{\"object\":\"page\",\"entry\":[{\"id\":\"" + PAGE_ID
                + "\",\"messaging\":[{\"sender\":{\"id\":\"person-demo-001\"},"
                + "\"recipient\":{\"id\":\"" + PAGE_ID + "\"},\"timestamp\":" + timestamp
                + ",\"message\":{\"mid\":\"" + messageId + "\",\"text\":\"Do you have mint tea?\"}}]}]}")
                .getBytes(StandardCharsets.UTF_8);
    }

    private static String signature(byte[] payload, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));
    }

    private Session registerVerifyLogin(String email, Csrf csrf) throws Exception {
        mvc.perform(post("/api/auth/register")
                        .cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AuthDtos.RegisterRequest("Meta", "Owner", email,
                                "+21612345678", "safe-long-password-42", "Meta Workspace"))))
                .andExpect(status().isAccepted());

        MvcResult mailbox = mvc.perform(get("/api/dev/mailbox/{email}", email))
                .andExpect(status().isOk()).andReturn();
        String link = json.readTree(mailbox.getResponse().getContentAsString()).get("link").asText();
        Matcher matcher = TOKEN.matcher(link);
        assertThat(matcher.find()).isTrue();
        mvc.perform(post("/api/auth/verify-email")
                        .cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AuthDtos.EmailTokenRequest(matcher.group(1)))))
                .andExpect(status().isOk());
        MvcResult login = mvc.perform(post("/api/auth/login")
                        .cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AuthDtos.LoginRequest(email, "safe-long-password-42"))))
                .andExpect(status().isOk()).andReturn();
        Cookie access = login.getResponse().getCookie("PP_ACCESS");
        assertThat(access).isNotNull();
        return new Session(access);
    }

    private Csrf csrf() throws Exception {
        MvcResult result = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        String value = json.readTree(result.getResponse().getContentAsString()).get("token").asText();
        return new Csrf(value, result.getResponse().getCookie("XSRF-TOKEN"));
    }

    private record Csrf(String value, Cookie cookie) { }
    private record Session(Cookie accessCookie) { }
}
