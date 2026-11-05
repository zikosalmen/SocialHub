package tn.pagepilot.gateway.catalog;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

/** Shared business and XML-safety checks for every catalogue input. */
final class ProductRecordValidator {
    private static final Pattern CURRENCY = Pattern.compile("[A-Z]{3}");
    private static final Pattern PRODUCT_ID = Pattern.compile("[A-Za-z0-9._:-]{1,128}");
    private static final BigDecimal MAX_PRICE = new BigDecimal("999999999999.99");

    private ProductRecordValidator() {
    }

    static ProductRecord validate(ProductRecord input) {
        Objects.requireNonNull(input, "product must not be null");
        String id = required(input.id(), "id", 128);
        if (!PRODUCT_ID.matcher(id).matches()) {
            throw invalid("Product id contains unsupported characters");
        }
        String name = required(input.name(), "name", 200);
        String category = required(input.category(), "category", 100);
        String description = optional(input.description(), "description", 2_000);
        String currency = required(input.currency(), "currency", 3).toUpperCase(Locale.ROOT);
        if (!CURRENCY.matcher(currency).matches()) {
            throw invalid("Currency must be a three-letter uppercase code");
        }
        BigDecimal price = money(input.price(), "price");
        BigDecimal discount = input.discountedPrice() == null ? null : money(input.discountedPrice(), "discounted price");
        if (discount != null && discount.compareTo(price) > 0) {
            throw invalid("Discounted price must not exceed price");
        }
        if (input.stock() < 0) {
            throw invalid("Stock must be zero or greater");
        }
        String url = optional(input.url(), "url", 2_048);
        if (url != null) {
            URI parsed;
            try {
                parsed = URI.create(url);
            } catch (IllegalArgumentException malformed) {
                throw invalid("Product URL is invalid");
            }
            if (!"https".equalsIgnoreCase(parsed.getScheme()) || parsed.getHost() == null
                    || parsed.getUserInfo() != null || parsed.getFragment() != null) {
                throw invalid("Product URL must be an HTTPS URL without credentials or a fragment");
            }
        }
        return new ProductRecord(id, name, category, description, price, discount, currency, input.stock(), url);
    }

    private static BigDecimal money(BigDecimal value, String field) {
        if (value == null || value.signum() < 0 || value.compareTo(MAX_PRICE) > 0) {
            throw invalid(field + " must be between 0 and 999999999999.99 with at most two decimals");
        }
        try {
            return value.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException tooPrecise) {
            throw invalid(field + " must have at most two decimals");
        }
    }

    private static String required(String value, String field, int maxLength) {
        String cleaned = value == null ? "" : value.strip();
        if (cleaned.isEmpty() || cleaned.length() > maxLength || !isXml10(cleaned)) {
            throw invalid(field + " is missing, too long, or contains unsupported XML characters");
        }
        return cleaned;
    }

    private static String optional(String value, String field, int maxLength) {
        String cleaned = value == null ? null : value.strip();
        if (cleaned == null || cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.length() > maxLength || !isXml10(cleaned)) {
            throw invalid(field + " is too long or contains unsupported XML characters");
        }
        return cleaned;
    }

    private static boolean isXml10(String value) {
        return value.codePoints().allMatch(point -> point == 0x9 || point == 0xA || point == 0xD
                || (point >= 0x20 && point <= 0xD7FF)
                || (point >= 0xE000 && point <= 0xFFFD)
                || (point >= 0x10000 && point <= 0x10FFFF));
    }

    private static CatalogImportException invalid(String message) {
        return new CatalogImportException("INVALID_PRODUCT", message);
    }
}
