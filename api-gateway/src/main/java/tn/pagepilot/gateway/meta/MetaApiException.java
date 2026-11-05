package tn.pagepilot.gateway.meta;

/** Sanitized failure from the configured Meta Graph API endpoint. */
public final class MetaApiException extends RuntimeException {
    public MetaApiException(String message) {
        super(message);
    }
}
