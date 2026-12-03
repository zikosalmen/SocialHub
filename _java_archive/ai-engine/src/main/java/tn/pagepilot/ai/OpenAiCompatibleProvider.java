package tn.pagepilot.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Universal OpenAI-compatible HTTP client for LLM providers (OpenAI, Gemini OpenAI-endpoint,
 * Groq, Mistral, Ollama, vLLM).
 * Enforces JSON mode and never leaks credentials or untrusted prompts in logs.
 */
public final class OpenAiCompatibleProvider implements AiProvider {
    private static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(20);
    private final String baseUrl;
    private final String apiKey;
    private final String model;
    private final Duration timeout;
    private final ObjectMapper json;
    private final Supplier<HttpClient> clientSupplier;
    private volatile HttpClient client;

    public OpenAiCompatibleProvider(String baseUrl, String apiKey, String model) {
        this(baseUrl, apiKey, model, DEFAULT_TIMEOUT, new ObjectMapper(), null);
    }

    public OpenAiCompatibleProvider(
            String baseUrl,
            String apiKey,
            String model,
            Duration timeout,
            ObjectMapper json,
            HttpClient client) {
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new IllegalArgumentException("baseUrl is required");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalArgumentException("apiKey is required");
        }
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.apiKey = apiKey.strip();
        this.model = (model == null || model.isBlank()) ? "gpt-4o-mini" : model.strip();
        this.timeout = timeout == null ? DEFAULT_TIMEOUT : timeout;
        this.json = json == null ? new ObjectMapper() : json;
        if (client != null) {
            this.client = client;
            this.clientSupplier = () -> client;
        } else {
            this.clientSupplier = () -> HttpClient.newBuilder()
                    .connectTimeout(this.timeout)
                    .build();
        }
    }

    @Override
    public AiProviderResponse generate(AiPrompt prompt) {
        try {
            String requestPayload = buildRequestPayload(prompt);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/chat/completions"))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(requestPayload))
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new AiProviderException("AI upstream returned HTTP " + response.statusCode());
            }

            return parseCompletionResponse(response.body());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AiProviderException("AI upstream request interrupted", ex);
        } catch (IOException ex) {
            throw new AiProviderException("AI upstream communication failed", ex);
        }
    }

    private String buildRequestPayload(AiPrompt prompt) throws IOException {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", model);
        payload.put("temperature", 0.2);
        payload.put("response_format", Map.of("type", "json_object"));

        List<Map<String, String>> messages = List.of(
                Map.of("role", "system", "content", prompt.systemInstructions()
                        + " Respond with valid JSON matching: {\"decision\": \"ANSWER\"|\"HANDOFF\"|\"GENERATE\", "
                        + "\"reply\": string or null, \"confidence\": number 0..1, \"evidenceProductIds\": [string], "
                        + "\"variants\": [{\"body\": string, \"evidenceProductIds\": [string]}]}"),
                Map.of("role", "user", "content", prompt.inputJson())
        );
        payload.put("messages", messages);
        return json.writeValueAsString(payload);
    }

    private AiProviderResponse parseCompletionResponse(String responseJson) throws IOException {
        JsonNode root = json.readTree(responseJson);
        JsonNode choice = root.path("choices").path(0);
        String content = choice.path("message").path("content").asText("");
        if (content.isBlank()) {
            throw new AiProviderException("AI upstream returned empty completion content");
        }

        JsonNode structured = json.readTree(content);
        String decisionStr = structured.path("decision").asText("HANDOFF").toUpperCase();
        AiProviderResponse.Decision decision = switch (decisionStr) {
            case "ANSWER" -> AiProviderResponse.Decision.ANSWER;
            case "GENERATE" -> AiProviderResponse.Decision.GENERATE;
            default -> AiProviderResponse.Decision.HANDOFF;
        };

        String reply = structured.hasNonNull("reply") ? structured.path("reply").asText() : null;
        double confidence = structured.path("confidence").asDouble(0.0);

        List<String> evidence = new ArrayList<>();
        JsonNode evidenceArray = structured.path("evidenceProductIds");
        if (evidenceArray.isArray()) {
            for (JsonNode item : evidenceArray) {
                if (item.isTextual() && !item.asText().isBlank()) {
                    evidence.add(item.asText().strip());
                }
            }
        }

        List<AiProviderResponse.Variant> variants = new ArrayList<>();
        JsonNode variantsArray = structured.path("variants");
        if (variantsArray.isArray()) {
            for (JsonNode node : variantsArray) {
                String body = node.path("body").asText("");
                List<String> vEvidence = new ArrayList<>();
                JsonNode vEvArray = node.path("evidenceProductIds");
                if (vEvArray.isArray()) {
                    for (JsonNode ve : vEvArray) {
                        if (ve.isTextual() && !ve.asText().isBlank()) {
                            vEvidence.add(ve.asText().strip());
                        }
                    }
                }
                variants.add(new AiProviderResponse.Variant(body, vEvidence));
            }
        }

        JsonNode usage = root.path("usage");
        int promptTokens = usage.path("prompt_tokens").asInt(0);
        int completionTokens = usage.path("completion_tokens").asInt(0);

        return new AiProviderResponse(
                decision,
                reply,
                confidence,
                evidence,
                variants,
                "openai-compatible",
                model,
                promptTokens,
                completionTokens);
    }

    private HttpClient getHttpClient() {
        if (client == null) {
            synchronized (this) {
                if (client == null) {
                    client = clientSupplier.get();
                }
            }
        }
        return client;
    }
}

