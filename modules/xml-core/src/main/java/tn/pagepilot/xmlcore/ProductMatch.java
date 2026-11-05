package tn.pagepilot.xmlcore;

import java.math.BigDecimal;

public record ProductMatch(
        String id,
        String name,
        String category,
        BigDecimal price,
        BigDecimal discountedPrice,
        String currency,
        int stock,
        String description,
        String url) {

    public String productId() {
        return id;
    }
}
