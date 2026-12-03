package tn.pagepilot.ai;

/** Provider boundary; implementations must not persist prompts or log user content. */
public interface AiProvider {
    AiProviderResponse generate(AiPrompt prompt);
}
