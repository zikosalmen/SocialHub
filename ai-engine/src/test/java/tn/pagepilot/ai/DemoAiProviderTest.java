package tn.pagepilot.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class DemoAiProviderTest {

    private final DemoAiProvider provider = new DemoAiProvider();

    @Test
    void handsOffWhenNoCatalogueEvidenceProvided() {
        AiPrompt prompt = new AiPrompt("REPLY", "sys", "{\"task\":\"REPLY\",\"catalogueEvidence\":[]}");
        AiProviderResponse response = provider.generate(prompt);

        assertEquals(AiProviderResponse.Decision.HANDOFF, response.decision());
        assertNull(response.reply());
        assertEquals(0.0, response.confidence());
        assertTrue(response.evidenceProductIds().isEmpty());
    }

    @Test
    void formatsGroundedArabicReply() {
        String inputJson = """
                {
                  "task": "REPLY",
                  "language": "ar",
                  "catalogueEvidence": [
                    {
                      "productId": "PRD-1",
                      "name": "خبز القمح",
                      "category": "مخبوزات",
                      "price": "3.500",
                      "currency": "TND",
                      "stock": 10,
                      "url": "https://example.test/bread"
                    }
                  ]
                }
                """;
        AiPrompt prompt = new AiPrompt("REPLY", "sys", inputJson);
        AiProviderResponse response = provider.generate(prompt);

        assertEquals(AiProviderResponse.Decision.ANSWER, response.decision());
        assertNotNull(response.reply());
        assertTrue(response.reply().contains("خبز القمح"));
        assertTrue(response.reply().contains("3.500 TND"));
    }

    @Test
    void clampsRequestedPostVariantsBetweenOneAndFive() {
        String inputJson = """
                {
                  "task": "POST",
                  "language": "fr",
                  "requestedVariants": 10,
                  "catalogueEvidence": [
                    {
                      "productId": "PRD-1",
                      "name": "Pain complet",
                      "category": "boulangerie",
                      "price": "3.800",
                      "currency": "TND",
                      "stock": 5,
                      "url": "https://example.test/bread"
                    }
                  ]
                }
                """;
        AiPrompt prompt = new AiPrompt("POST", "sys", inputJson);
        AiProviderResponse response = provider.generate(prompt);

        assertEquals(AiProviderResponse.Decision.GENERATE, response.decision());
        // Clamped to 5 max
        assertEquals(5, response.variants().size());
    }
}

