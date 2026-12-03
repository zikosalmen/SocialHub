package tn.pagepilot.gateway.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
class AuthTenantSecurityIntegrationTest {
    private static final Pattern TOKEN = Pattern.compile("[?&]token=([A-Za-z0-9_-]{32,128})");

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    LocalEmailOutbox outbox;

    @Test
    void emailVerificationCookieSessionsCsrfAndTenantIsolationWorkTogether() throws Exception {
        Csrf csrf = csrf();
        Session owner = registerVerifyLogin("owner-" + UUID.randomUUID() + "@example.test", csrf);
        Session other = registerVerifyLogin("other-" + UUID.randomUUID() + "@example.test", csrf);

        jdbc.update("UPDATE users SET failed_login_count = 8, locked_until = ? WHERE id = ?",
                java.sql.Timestamp.from(java.time.Instant.now().plusSeconds(1800)), UUID.fromString(owner.userId()));
        mvc.perform(post("/api/auth/login")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AuthDtos.LoginRequest(owner.email(), "incorrect-password"))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AuthDtos.LoginRequest(owner.email(), "safe-long-password-42"))))
                .andExpect(status().isOk());

        mvc.perform(post("/api/auth/refresh")
                        .cookie(owner.refreshCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/refresh")
                        .cookie(owner.refreshCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isUnauthorized());

        MvcResult imported = mvc.perform(multipart("/api/catalogues/import/file")
                        .file(new MockMultipartFile("file", "products.csv", "text/csv",
                                "id,name,category,price,currency,stock\np-1,Tea,Drinks,12.50,TND,4"
                                        .getBytes(StandardCharsets.UTF_8)))
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(imported.getResponse().getContentAsString()).contains("SUCCEEDED");

        mvc.perform(get("/api/catalogues/current").cookie(owner.accessCookie(), csrf.cookie()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/catalogues/current").cookie(other.accessCookie(), csrf.cookie()))
                .andExpect(status().isNotFound());

        String[] ownerId = {owner.userId()};
        String[] ownerTenant = {owner.tenantId()};
        jdbc.update("UPDATE tenant_memberships SET role = 'AGENT' WHERE tenant_id = ? AND user_id = ?",
                UUID.fromString(ownerTenant[0]), UUID.fromString(ownerId[0]));
        mvc.perform(multipart("/api/catalogues/import/file")
                        .file(new MockMultipartFile("file", "products.csv", "text/csv",
                                "id,name,category,price,currency,stock\np-2,Coffee,Drinks,9.00,TND,3"
                                        .getBytes(StandardCharsets.UTF_8)))
                        .cookie(owner.accessCookie(), csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.value()))
                .andExpect(status().isForbidden());
    }

    @Test
    void cookieAuthenticatedWritesRequireCsrfAndSameSiteCorsIsExact() throws Exception {
        mvc.perform(post("/api/catalogues/import/rest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        MvcResult rejectedOrigin = mvc.perform(get("/api/auth/csrf")
                        .header("Origin", "https://attacker.invalid"))
                .andReturn();
        assertThat(rejectedOrigin.getResponse().getHeader("Access-Control-Allow-Origin")).isNull();

        outbox.sendVerification("local-only@example.test", "http://localhost/verify?token=one-time");
        mvc.perform(get("/api/dev/mailbox/{email}", "local-only@example.test"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/dev/mailbox/{email}", "local-only@example.test")
                        .with(request -> {
                            request.setRemoteAddr("203.0.113.10");
                            return request;
                        })
                        .header("X-Forwarded-For", "127.0.0.1"))
                .andExpect(status().isNotFound());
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
        assertThat(sessionBody).doesNotContain("accessToken", "refreshToken");
        String accessCookie = session.getResponse().getCookie("PP_ACCESS").getValue();
        String refreshCookie = session.getResponse().getCookie("PP_REFRESH").getValue();
        String setCookieHeaders = String.join(";", session.getResponse().getHeaders("Set-Cookie"));
        assertThat(setCookieHeaders).contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth");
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
