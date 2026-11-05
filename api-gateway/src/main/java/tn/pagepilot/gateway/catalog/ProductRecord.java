package tn.pagepilot.gateway.catalog;

import java.math.BigDecimal;

public record ProductRecord(
        String id,
        String name,
        String category,
        String description,
        BigDecimal price,
        BigDecimal discountedPrice,
        String currency,
        int stock,
        String url) {
}
