package tn.pagepilot.gateway.auth;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import tn.pagepilot.gateway.catalog.CatalogImportException;
import tn.pagepilot.gateway.meta.MetaApiException;
import tn.pagepilot.gateway.meta.MetaFlowException;

@RestControllerAdvice
public final class AuthExceptionHandler {
    @ExceptionHandler(AuthService.AuthFailure.class)
    public ResponseEntity<Map<String, String>> authFailure(AuthService.AuthFailure failure) {
        return ResponseEntity.status(failure.status()).body(Map.of("error", failure.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> invalidRequest(MethodArgumentNotValidException failure) {
        return ResponseEntity.badRequest().body(Map.of("error", "Request validation failed"));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> statusFailure(ResponseStatusException failure) {
        HttpStatus status = HttpStatus.valueOf(failure.getStatusCode().value());
        String message = status.is4xxClientError() ? failure.getReason() : "Request failed";
        return ResponseEntity.status(status).body(Map.of("error", message == null ? "Request failed" : message));
    }

    @ExceptionHandler(CatalogImportException.class)
    public ResponseEntity<Map<String, Object>> catalogueFailure(CatalogImportException failure) {
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("error", failure.code());
        body.put("message", failure.getMessage());
        if (failure.row() > 0) {
            body.put("row", failure.row());
        }
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(MetaFlowException.class)
    public ResponseEntity<Map<String, String>> metaFailure(MetaFlowException failure) {
        return ResponseEntity.status(failure.status()).body(Map.of("error", failure.getMessage()));
    }

    @ExceptionHandler(MetaApiException.class)
    public ResponseEntity<Map<String, String>> metaUpstreamFailure(MetaApiException failure) {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(Map.of("error", "The Meta service could not complete the request"));
    }
}
