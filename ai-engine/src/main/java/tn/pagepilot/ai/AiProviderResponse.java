package tn.pagepilot.ai;

import java.util.List;

public record AiProviderResponse(
        Decision decision,
        String reply,
        double confidence,
        List<String> evidenceProductIds,
        List<Variant> variants,
        String provider,
        String model,
        int inputTokens,
        int outputTokens) {

    public AiProviderResponse {
        evidenceProductIds = evidenceProductIds == null ? List.of() : List.copyOf(evidenceProductIds);
        variants = variants == null ? List.of() : List.copyOf(variants);
    }

    public enum Decision { ANSWER, HANDOFF, GENERATE }

    public record Variant(String body, List<String> evidenceProductIds) {
        public Variant {
            evidenceProductIds = evidenceProductIds == null ? List.of() : List.copyOf(evidenceProductIds);
        }
    }
}
