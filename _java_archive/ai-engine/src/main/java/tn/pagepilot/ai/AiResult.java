package tn.pagepilot.ai;

import java.util.List;

public record AiResult(
        String status,
        String reply,
        double confidence,
        List<String> evidenceProductIds,
        List<Variant> variants,
        String provider,
        String model,
        int inputTokens,
        int outputTokens) {

    public AiResult {
        evidenceProductIds = evidenceProductIds == null ? List.of() : List.copyOf(evidenceProductIds);
        variants = variants == null ? List.of() : List.copyOf(variants);
    }

    public record Variant(String variantId, String body, List<String> evidenceProductIds) {
        public Variant {
            evidenceProductIds = List.copyOf(evidenceProductIds);
        }
    }
}
