package tn.pagepilot.mockmeta;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(MockMetaController.class)
@AutoConfigureMockMvc(addFilters = false)
class MockMetaContractTest {
    @Autowired MockMvc mvc;

    @Test
    void localOAuthAndGraphRoutesUseTheConfiguredVersionAndPageToken() throws Exception {
        mvc.perform(get("/oauth/authorize")
                        .param("client_id", "pagepilot-local")
                        .param("redirect_uri", "http://127.0.0.1:8080/api/meta/oauth/callback")
                        .param("response_type", "code")
                        .param("state", "A".repeat(43)))
                .andExpect(status().isFound())
                .andExpect(header().string("Location",
                        org.hamcrest.Matchers.containsString("code=pagepilot-demo-code")))
                .andExpect(header().string("Location", org.hamcrest.Matchers.containsString("state=")));

        mvc.perform(get("/v27.0/oauth/access_token")
                        .param("client_id", "pagepilot-local")
                        .param("client_secret", "pagepilot-local-secret")
                        .param("redirect_uri", "http://127.0.0.1:8080/api/meta/oauth/callback")
                        .param("code", "pagepilot-demo-code"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access_token").value("pagepilot-demo-user-token"));

        mvc.perform(get("/v27.0/oauth/access_token")
                        .param("client_id", "pagepilot-local")
                        .param("client_secret", "pagepilot-local-secret")
                        .param("grant_type", "fb_exchange_token")
                        .param("fb_exchange_token", "pagepilot-demo-user-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expires_in").value(5184000));

        mvc.perform(get("/v27.0/me/accounts")
                        .header("Authorization", "Bearer pagepilot-demo-long-lived-user-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value("page-demo-001"));

        mvc.perform(post("/v27.0/page-demo-001/feed")
                        .header("Authorization", "Bearer pagepilot-demo-page-token")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"Hello Page\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNotEmpty());
    }

    @Test
    void mockRejectsWrongSecretsTokensAndUnconfiguredGraphVersions() throws Exception {
        mvc.perform(get("/v27.0/oauth/access_token")
                        .param("client_id", "pagepilot-local")
                        .param("client_secret", "wrong-secret")
                        .param("redirect_uri", "http://127.0.0.1:8080/api/meta/oauth/callback")
                        .param("code", "pagepilot-demo-code"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/v27.0/me/accounts").header("Authorization", "Bearer wrong-token"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/v26.0/me/accounts")
                        .header("Authorization", "Bearer pagepilot-demo-long-lived-user-token"))
                .andExpect(status().isNotFound());
    }
}
