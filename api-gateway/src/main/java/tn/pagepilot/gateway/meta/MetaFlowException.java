package tn.pagepilot.gateway.meta;

import org.springframework.http.HttpStatus;

public final class MetaFlowException extends RuntimeException {
    private final HttpStatus status;

    public MetaFlowException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus status() { return status; }
}
