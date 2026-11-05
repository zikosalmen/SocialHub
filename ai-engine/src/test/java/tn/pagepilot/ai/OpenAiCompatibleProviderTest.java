package tn.pagepilot.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class OpenAiCompatibleProviderTest {

    private HttpServer server;
    private String serverUrl;
    private final AtomicReference<String> capturedAuthHeader = new AtomicReference<>();
    private final AtomicReference<String> capturedBody = new AtomicReference<>();
    private int responseStatus = 200;
    private String responseBody = "";

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat/completions", exchange -> {
            capturedAuthHeader.set(exchange.getRequestHeaders().getFirst("Authorization"));
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] bytes = responseBody.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(responseStatus, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        serverUrl = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("Sends Bearer token and JSON schema prompt, parses successful completion")
    void sendsAuthAndParsesSuccessfulResponse() {
        responseStatus = 200;
        responseBody = """
                {
                  "choices": [
                    {
                      "message": {
                        "content": "{\\"decision\\":\\"ANSWER\\",\\"reply\\":\\"Le pain complet est à 3.800 TND.\\",\\"confidence\\":0.94,\\"evidenceProductIds\\":[\\"BREAD-001\\"]}"
                      }
                    }
                  ],
                  "usage": {
                    "prompt_tokens": 120,
                    "completion_tokens": 35
                  }
                }
                """;

        OpenAiCompatibleProvider provider = new OpenAiCompatibleProvider(
                serverUrl,
                "sk-test-secret-key",
                "gpt-4o-mini",
                Duration.ofSeconds(5),
                new ObjectMapper(),
                null);

        AiPrompt prompt = new AiPrompt("REPLY", "Instruction système", "{\"task\":\"REPLY\"}");
        AiProviderResponse response = provider.generate(prompt);

        assertEquals("Bearer sk-test-secret-key", capturedAuthHeader.get());
        assertTrue(capturedBody.get().contains("response_format"));
        assertTrue(capturedBody.get().contains("gpt-4o-mini"));

        assertEquals(AiProviderResponse.Decision.ANSWER, response.decision());
        assertEquals("Le pain complet est à 3.800 TND.", response.reply());
        assertEquals(0.94, response.confidence(), 0.001);
        assertEquals(List.of("BREAD-001"), response.evidenceProductIds());
        assertEquals(120, response.inputTokens());
        assertEquals(35, response.outputTokens());
        assertEquals("openai-compatible", response.provider());
    }

    @Test
    @DisplayName("Handles HTTP error safely without leaking API key")
    void handlesHttpErrorsWithoutLeakingKey() {
        responseStatus = 401;
        responseBody = "{\"error\": {\"message\": \"Invalid API key\"}}";

        OpenAiCompatibleProvider provider = new OpenAiCompatibleProvider(
                serverUrl,
                "super-secret-key-123",
                "gpt-4o-mini",
                Duration.ofSeconds(5),
                new ObjectMapper(),
                null);

        AiPrompt prompt = new AiPrompt("REPLY", "sys", "{}");
        AiProviderException ex = assertThrows(AiProviderException.class, () -> provider.generate(prompt));

        assertTrue(ex.getMessage().contains("HTTP 401"));
        assertFalse(ex.getMessage().contains("super-secret-key-123"));
    }
}

