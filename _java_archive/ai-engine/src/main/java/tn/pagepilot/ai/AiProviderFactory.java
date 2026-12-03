package tn.pagepilot.ai;

import java.util.Locale;

/**
 * Creates the appropriate {@link AiProvider} based on environment or properties.
 * Defaults securely to {@link DemoAiProvider} when no external API key is configured.
 */
public final class AiProviderFactory {

    private AiProviderFactory() {
    }

    public static AiProvider createFromEnv() {
        String provider = System.getenv("PAGEPILOT_AI_PROVIDER");
        String apiKey = System.getenv("PAGEPILOT_AI_API_KEY");
        String baseUrl = System.getenv("PAGEPILOT_AI_BASE_URL");
        String model = System.getenv("PAGEPILOT_AI_MODEL");
        return create(provider, apiKey, baseUrl, model);
    }

    public static AiProvider create(String provider, String apiKey, String baseUrl, String model) {
        String normalized = provider == null ? "demo" : provider.strip().toLowerCase(Locale.ROOT);
        if ("gemini".equals(normalized)) {
            if (apiKey == null || apiKey.isBlank()) {
                return new DemoAiProvider();
            }
            String url = (baseUrl == null || baseUrl.isBlank())
                    ? "https://generativelanguage.googleapis.com/v1beta/openai"
                    : baseUrl.strip();
            String chosenModel = (model == null || model.isBlank()) ? "gemini-1.5-flash" : model.strip();
            return new OpenAiCompatibleProvider(url, apiKey, chosenModel);
        }
        if ("openai".equals(normalized) || "openai-compatible".equals(normalized)) {
            if (apiKey == null || apiKey.isBlank()) {
                // Secure fallback to demo mode in local development
                return new DemoAiProvider();
            }
            String url = (baseUrl == null || baseUrl.isBlank()) ? "https://api.openai.com/v1" : baseUrl.strip();
            String chosenModel = (model == null || model.isBlank()) ? "gpt-4o-mini" : model.strip();
            return new OpenAiCompatibleProvider(url, apiKey, chosenModel);
        }
        return new DemoAiProvider();
    }
}

