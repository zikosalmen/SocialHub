package tn.pagepilot.gateway.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tn.pagepilot.gateway.auth.AuthDtos;
import tn.pagepilot.gateway.auth.LocalEmailOutbox;
import tn.pagepilot.gateway.catalog.CatalogRepository;
import tn.pagepilot.gateway.tenant.OnboardingDtos;
import tn.pagepilot.gateway.tenant.OnboardingRepository;

@SpringBootTest
@AutoConfigureMockMvc
class AiControllerIntegrationTest {
    private static final Pattern TOKEN = Pattern.compile("[?&]token=([A-Za-z0-9_-]{32,128})");

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    LocalEmailOutbox outbox;

    @Autowired
    CatalogRepository catalogRepository;

    @Autowired
    OnboardingRepository onboardingRepository;

    @Test
    @DisplayName("Complete AI workflow: inbox listing, grounded draft reply, and post generation with tenant isolation")
    void endToEndAiDraftsAndPostGenerationWorkflow() throws Exception {
        Csrf csrf = csrf();
        Session tenantA = registerVerifyLogin("ai-owner-" + UUID.randomUUID() + "@example.test", csrf);
        Session tenantB = registerVerifyLogin("ai-other-" + UUID.randomUUID() + "@example.test", csrf);

        UUID tenantAId = UUID.fromString(tenantA.tenantId());
        UUID tenantBId = UUID.fromString(tenantB.tenantId());

        // 1. Setup tenant A catalogue and brand settings
        String catalogueXml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <catalogue xmlns="urn:pagepilot:catalogue:v1" sourceSystem="demo-shop" syncedAt="2026-11-05T10:00:00Z">
                    <product id="TEA-001" currency="TND">
                        <name>Thé vert aux amandes</name>
                        <category>boissons</category>
                        <description>Thé vert bio parfumé aux amandes grillées.</description>
                        <price>14.500</price>
                        <stock>25</stock>
                        <url>https://shop.example.test/products/tea-001</url>
                    </product>
                </catalogue>
                """;
        catalogRepository.saveCatalogue(tenantAId, catalogueXml, 1, Instant.now());
        onboardingRepository.save(tenantAId, new OnboardingDtos.SaveRequest(
                "Maison du Thé",
                "Chaleureux et élégant",
                List.of("fr", "en"),
                "Toujours mentionner nos thés biologiques",
                "Bonjour ! Quel thé préférez-vous ?",
                "9h-18h",
                "Livraison 48h",
                "Retours 14j",
                Set.of("messenger", "posts")));

        // 2. Insert incoming Meta event for tenant A
        UUID eventAId = UUID.randomUUID();
        Instant now = Instant.now();
        jdbc.update("""
                INSERT INTO meta_webhook_events (id, tenant_id, external_page_id, external_event_key,
                    external_item_id, sender_id, event_type, body_text, canonical_xml, occurred_at,
                    reply_window_expires_at, received_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                eventAId, tenantAId, "page-tea-01", "key-" + eventAId, "item-101", "customer-202",
                "messenger", "Bonjour, quel est le prix du thé vert aux amandes ?",
                "<canonicalMessage xmlns=\"urn:pagepilot:messages:v1\"><body/></canonicalMessage>",
                Timestamp.from(now), Timestamp.from(now.plusSeconds(86400)), Timestamp.from(now));

        // 3. GET /api/inbox/events as tenant A
        mvc.perform(get("/api/inbox/events")
                        .cookie(tenantA.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(eventAId.toString()))
                .andExpect(jsonPath("$[0].bodyText").value("Bonjour, quel est le prix du thé vert aux amandes ?"))
                .andExpect(jsonPath("$[0].isWithinWindow").value(true));

        // 4. POST /api/inbox/events/{eventId}/ai-draft as tenant A -> grounded reply
        mvc.perform(post("/api/inbox/events/" + eventAId + "/ai-draft")
                        .cookie(tenantA.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AiGatewayDtos.DraftReplyRequest("fr"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.reply").isNotEmpty())
                .andExpect(jsonPath("$.evidenceProductIds[0]").value("TEA-001"));

        // 5. Tenant B cannot access tenant A's event for drafting (Isolation)
        mvc.perform(post("/api/inbox/events/" + eventAId + "/ai-draft")
                        .cookie(tenantB.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AiGatewayDtos.DraftReplyRequest("fr"))))
                .andExpect(status().isNotFound());

        // 6. POST /api/posts/generate as tenant A -> generates requested variants
        var postRequest = new AiGatewayDtos.GeneratePostRequest(
                "Mettre en avant notre thé vert aux amandes",
                "fr",
                List.of("TEA-001"),
                2);

        mvc.perform(post("/api/posts/generate")
                        .cookie(tenantA.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(postRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.variants.length()").value(2))
                .andExpect(jsonPath("$.variants[0].evidenceProductIds[0]").value("TEA-001"));
    }

    private Session registerVerifyLogin(String email, Csrf csrf) throws Exception {
        String registration = json.writeValueAsString(new AuthDtos.RegisterRequest(
                "Test", "User", email, "+21612345678", "safe-long-password-42", "Workspace " + UUID.randomUUID()));
        mvc.perform(post("/api/auth/register")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registration))
                .andExpect(status().isAccepted());

        MvcResult mailbox = mvc.perform(get("/api/dev/mailbox/{email}", email))
                .andExpect(status().isOk()).andReturn();
        String link = json.readTree(mailbox.getResponse().getContentAsString()).get("link").asText();
        Matcher tokenMatcher = TOKEN.matcher(link);
        assertThat(tokenMatcher.find()).isTrue();
        String verify = json.writeValueAsString(new AuthDtos.EmailTokenRequest(tokenMatcher.group(1)));
        mvc.perform(post("/api/auth/verify-email")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(verify))
                .andExpect(status().isOk());

        String login = json.writeValueAsString(new AuthDtos.LoginRequest(email, "safe-long-password-42"));
        MvcResult session = mvc.perform(post("/api/auth/login")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(login))
                .andExpect(status().isOk()).andReturn();
        String sessionBody = session.getResponse().getContentAsString();
        String accessCookie = session.getResponse().getCookie("PP_ACCESS").getValue();
        String refreshCookie = session.getResponse().getCookie("PP_REFRESH").getValue();
        var body = json.readTree(sessionBody);
        return new Session(email, body.get("userId").asText(), body.get("tenantId").asText(),
                new Cookie("PP_ACCESS", accessCookie), new Cookie("PP_REFRESH", refreshCookie));
    }

    private Csrf csrf() throws Exception {
        MvcResult result = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        String value = json.readTree(result.getResponse().getContentAsString()).get("token").asText();
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).isNotNull();
        return new Csrf(value, cookie);
    }

    private record Csrf(String value, Cookie cookie) {
    }

    private record Session(String email, String userId, String tenantId, Cookie accessCookie, Cookie refreshCookie) {
    }
}

