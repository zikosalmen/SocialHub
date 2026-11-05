package tn.pagepilot.ai;

import java.util.List;

/** Tenant-scoped brand settings and the already validated canonical catalogue XML. */
public record AiContext(
        String brandName,
        String tone,
        List<String> languages,
        String rules,
        String examples,
        String hours,
        String shippingPolicy,
        String returnPolicy,
        String catalogueXml) {

    public AiContext {
        languages = (languages == null || languages.isEmpty())
                ? List.of("fr", "en", "ar")
                : List.copyOf(languages);
    }
}
