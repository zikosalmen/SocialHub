package tn.pagepilot.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Deterministic local AI provider for tests and demonstrations without external API keys.
 * Grounded strictly in the supplied catalogue evidence.
 */
public final class DemoAiProvider implements AiProvider {
    private final ObjectMapper json;

    public DemoAiProvider() {
        this(new ObjectMapper());
    }

    public DemoAiProvider(ObjectMapper json) {
        this.json = json;
    }

    @Override
    public AiProviderResponse generate(AiPrompt prompt) {
        try {
            JsonNode root = json.readTree(prompt.inputJson());
            String task = root.path("task").asText("REPLY");
            String language = root.path("language").asText("fr").toLowerCase(Locale.ROOT);
            JsonNode evidenceNode = root.path("catalogueEvidence");
            if (!evidenceNode.isArray() || evidenceNode.isEmpty()) {
                return new AiProviderResponse(
                        AiProviderResponse.Decision.HANDOFF,
                        null,
                        0.0,
                        List.of(),
                        List.of(),
                        "demo",
                        "demo-rules-v1",
                        60,
                        10);
            }

            List<ProductInfo> evidence = new ArrayList<>();
            for (JsonNode item : evidenceNode) {
                evidence.add(new ProductInfo(
                        item.path("productId").asText(""),
                        item.path("name").asText(""),
                        item.path("category").asText(""),
                        item.path("price").asText("0"),
                        item.path("currency").asText("TND"),
                        item.path("stock").asInt(0),
                        item.path("url").asText("")));
            }

            if ("POST".equalsIgnoreCase(task)) {
                int requested = Math.max(1, Math.min(5, root.path("requestedVariants").asInt(1)));
                List<AiProviderResponse.Variant> variants = new ArrayList<>();
                for (int i = 0; i < requested; i++) {
                    ProductInfo product = evidence.get(i % evidence.size());
                    String body = buildPostBody(language, i + 1, product);
                    variants.add(new AiProviderResponse.Variant(body, List.of(product.id())));
                }
                List<String> cited = variants.stream()
                        .flatMap(v -> v.evidenceProductIds().stream())
                        .distinct()
                        .toList();
                return new AiProviderResponse(
                        AiProviderResponse.Decision.GENERATE,
                        null,
                        0.95,
                        cited,
                        variants,
                        "demo",
                        "demo-rules-v1",
                        200 + (requested * 40),
                        80 * requested);
            }

            ProductInfo primary = evidence.getFirst();
            String reply = buildReplyBody(language, primary);
            return new AiProviderResponse(
                    AiProviderResponse.Decision.ANSWER,
                    reply,
                    0.92,
                    List.of(primary.id()),
                    List.of(),
                    "demo",
                    "demo-rules-v1",
                    140,
                    45);
        } catch (Exception ex) {
            throw new AiProviderException("Demo AI provider failed to process prompt", ex);
        }
    }

    private static String buildReplyBody(String language, ProductInfo product) {
        String urlPart = product.url().isBlank() ? "" : " " + product.url();
        if (language.startsWith("en")) {
            String stockPart = product.stock() > 0 ? " (in stock)." : " (currently out of stock).";
            return "Hello! Based on our catalog, " + product.name() + " (" + product.category() + ") is available for "
                    + product.price() + " " + product.currency() + stockPart + urlPart;
        }
        if (language.startsWith("ar")) {
            String stockPart = product.stock() > 0 ? " (متوفر حالياً)." : " (غير متوفر حالياً).";
            return "مرحباً بكم! يسرنا إعلامكم أن منتج \"" + product.name() + "\" (" + product.category()
                    + ") متوفر بسعر " + product.price() + " " + product.currency() + stockPart + urlPart;
        }
        String stockPart = product.stock() > 0 ? " (en stock)." : " (actuellement en rupture de stock).";
        return "Bonjour ! D'après notre catalogue, " + product.name() + " (" + product.category() + ") est proposé au prix de "
                + product.price() + " " + product.currency() + stockPart + urlPart;
    }

    private static String buildPostBody(String language, int variantIndex, ProductInfo product) {
        String urlPart = product.url().isBlank() ? "" : " " + product.url();
        if (language.startsWith("en")) {
            return switch (variantIndex) {
                case 1 -> "Discover our highlighted item: " + product.name() + "! A must-have in "
                        + product.category() + " for only " + product.price() + " " + product.currency() + "." + urlPart;
                case 2 -> "Looking for quality? Try " + product.name() + " (" + product.price() + " "
                        + product.currency() + "). Share your thoughts below!";
                default -> "Spotlight on " + product.name() + " (" + product.category() + "): order today for "
                        + product.price() + " " + product.currency() + "!" + urlPart;
            };
        }
        if (language.startsWith("ar")) {
            return switch (variantIndex) {
                case 1 -> "اكتشفوا منتجنا المميز: " + product.name() + "! متوفر الآن في قسم "
                        + product.category() + " بسعر " + product.price() + " " + product.currency() + "." + urlPart;
                case 2 -> "هل تبحثون عن التميز؟ إليكم " + product.name() + " بسعر " + product.price() + " "
                        + product.currency() + ". شاركونا رأيكم في التعليقات!";
                default -> "عرض خاص على " + product.name() + " (" + product.category() + "): اطلبوه الآن بسعر "
                        + product.price() + " " + product.currency() + "!" + urlPart;
            };
        }
        return switch (variantIndex) {
            case 1 -> "Découvrez notre produit phare : " + product.name() + " ! Une référence incontournable en "
                    + product.category() + " disponible à seulement " + product.price() + " "
                    + product.currency() + "." + urlPart;
            case 2 -> "Envie de nouveauté ? Laissez-vous tenter par " + product.name() + " (" + product.price() + " "
                    + product.currency() + "). Qu'en pensez-vous ? Dites-le nous en commentaire !";
            default -> "Zoom sur " + product.name() + " (" + product.category() + ") : commandez dès aujourd'hui au prix de "
                    + product.price() + " " + product.currency() + " !" + urlPart;
        };
    }

    private record ProductInfo(
            String id,
            String name,
            String category,
            String price,
            String currency,
            int stock,
            String url) {
    }
}

