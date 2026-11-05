package tn.pagepilot.gateway.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank @Size(max = 80) String firstName,
            @NotBlank @Size(max = 80) String lastName,
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Pattern(regexp = "\\+[1-9][0-9]{1,14}") String phone,
            @NotBlank @Size(min = 12, max = 72) String password,
            @NotBlank @Size(min = 2, max = 120) String tenantName) {
    }

    public record LoginRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Size(max = 72) String password) {
    }

    public record EmailTokenRequest(@NotBlank @Size(max = 128) String token) {
    }

    public record PasswordResetRequest(@NotBlank @Email @Size(max = 320) String email) {
    }

    public record PasswordResetConfirmRequest(
            @NotBlank @Size(max = 128) String token,
            @NotBlank @Size(min = 12, max = 72) String newPassword) {
    }

    public record MessageResponse(String message) {
    }

    public record SessionResponse(String userId, String tenantId, String role, Instant accessExpiresAt) {
    }

    public record CsrfResponse(String headerName, String token) {
    }

    public record MailboxMessage(String subject, String link, Instant expiresAt) {
    }

    public record RefreshTokenRecord(String tokenHash, UUID familyId, UUID userId, Instant expiresAt,
                                     Instant revokedAt, String replacedByHash) {
    }
}
