package tn.pagepilot.gateway.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Account, verification, password-reset, and rotating refresh-token operations. */
@Service
public class AuthService {
    private static final String DUMMY_PASSWORD = "not-a-real-pagepilot-password";
    private static final int MAX_TOKEN_CHARS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;
    private final EmailDelivery emailDelivery;
    private final Clock clock;
    private final String webBaseUrl;
    private final Duration accessTokenTtl;
    private final Duration refreshTokenTtl;
    private final String dummyPasswordHash;

    public AuthService(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder,
            JwtEncoder jwtEncoder,
            EmailDelivery emailDelivery,
            Clock clock,
            @Value("${pagepilot.web.base-url:http://localhost:3000}") String webBaseUrl,
            @Value("${pagepilot.auth.access-token-ttl:P60D}") String accessTokenTtl,
            @Value("${pagepilot.auth.refresh-token-ttl:P60D}") String refreshTokenTtl) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
        this.emailDelivery = emailDelivery;
        this.clock = clock;
        this.webBaseUrl = webBaseUrl.replaceAll("/$", "");
        this.accessTokenTtl = Duration.parse(accessTokenTtl);
        this.refreshTokenTtl = Duration.parse(refreshTokenTtl);
        this.dummyPasswordHash = passwordEncoder.encode(DUMMY_PASSWORD);
    }

    @Transactional
    public void register(AuthDtos.RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (findAccount(email) != null) {
            return;
        }
        ensureBcryptLength(request.password());
        Instant now = clock.instant();
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO users (id, first_name, last_name, email, email_normalized,
                    phone_e164, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                userId, request.firstName().strip(), request.lastName().strip(),
                request.email().strip(), email, request.phone(), passwordEncoder.encode(request.password()),
                timestamp(now));
        jdbc.update("INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)",
                tenantId, request.tenantName().strip(), timestamp(now));
        jdbc.update("""
                INSERT INTO tenant_memberships (tenant_id, user_id, role, created_at)
                VALUES (?, ?, 'OWNER', ?)
                """, tenantId, userId, timestamp(now));

        String token = newOpaqueToken();
        jdbc.update("DELETE FROM email_verification_tokens WHERE user_id = ?", userId);
        jdbc.update("INSERT INTO email_verification_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                hashToken(token), userId, timestamp(now.plus(Duration.ofHours(24))));
        emailDelivery.sendVerification(email, webBaseUrl + "/verify-email?token=" + token);
    }

    @Transactional
    public TokenPair createDemoSession() {
        Instant now = clock.instant();
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();
        String demoEmail = "demo-" + System.currentTimeMillis() + "@pagepilot.tn";
        String emailNorm = normalizeEmail(demoEmail);

        jdbc.update("""
                INSERT INTO users (id, first_name, last_name, email, email_normalized,
                    phone_e164, password_hash, email_verified_at, created_at)
                VALUES (?, 'Démo', 'Manager', ?, ?, '+21699000111', ?, ?, ?)
                """,
                userId, demoEmail, emailNorm, passwordEncoder.encode("Demo1234!"),
                timestamp(now), timestamp(now));

        jdbc.update("INSERT INTO tenants (id, name, created_at) VALUES (?, 'Boulangerie Al Amal', ?)",
                tenantId, timestamp(now));

        jdbc.update("""
                INSERT INTO tenant_memberships (tenant_id, user_id, role, created_at)
                VALUES (?, ?, 'OWNER', ?)
                """, tenantId, userId, timestamp(now));

        Membership membership = new Membership(tenantId, "OWNER", "Boulangerie Al Amal");
        return mintTokenPair(userId, membership, UUID.randomUUID());
    }

    @Transactional
    public void verifyEmail(String token) {
        String hash = hashToken(validateToken(token));
        List<TokenOwner> rows = jdbc.query("""
                SELECT user_id, expires_at, consumed_at
                FROM email_verification_tokens WHERE token_hash = ?
                """, (rs, rowNum) -> new TokenOwner(
                rs.getObject("user_id", UUID.class), instant(rs.getTimestamp("expires_at")),
                instant(rs.getTimestamp("consumed_at"))), hash);
        if (rows.isEmpty()) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Verification link is invalid or expired");
        }
        TokenOwner owner = rows.getFirst();
        Instant now = clock.instant();
        if (owner.consumedAt() != null || !owner.expiresAt().isAfter(now)) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Verification link is invalid or expired");
        }
        int consumed = jdbc.update("""
                UPDATE email_verification_tokens SET consumed_at = ?
                WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?
                """, timestamp(now), hash, timestamp(now));
        if (consumed != 1) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Verification link is invalid or expired");
        }
        jdbc.update("UPDATE users SET email_verified_at = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?",
                timestamp(now), owner.userId());
    }

    @Transactional(noRollbackFor = AuthFailure.class)
    public TokenPair login(AuthDtos.LoginRequest request) {
        String email = normalizeEmail(request.email());
        Account account = findAccount(email);
        if (account == null) {
            passwordEncoder.matches(request.password(), dummyPasswordHash);
            throw invalidCredentials();
        }
        Instant now = clock.instant();
        boolean passwordMatches = passwordEncoder.matches(request.password(), account.passwordHash());
        if (!passwordMatches) {
            // Don't let an attacker turn failed attempts into a lockout for the real account owner.
            if (account.lockedUntil() != null && account.lockedUntil().isAfter(now)) {
                throw invalidCredentials();
            }
            int failures = account.failedLoginCount() + 1;
            Duration lock = failures >= 8 ? Duration.ofMinutes(30)
                    : failures >= 5 ? Duration.ofMinutes(5)
                    : failures >= 3 ? Duration.ofMinutes(1) : Duration.ZERO;
            jdbc.update("UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?",
                    failures, lock.isZero() ? null : timestamp(now.plus(lock)), account.userId());
            throw invalidCredentials();
        }
        if (account.emailVerifiedAt() == null) {
            throw new AuthFailure(HttpStatus.FORBIDDEN, "Verify your email before signing in");
        }
        jdbc.update("UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?", account.userId());
        Membership membership = findPrimaryMembership(account.userId());
        return mintTokenPair(account.userId(), membership, UUID.randomUUID());
    }

    @Transactional(noRollbackFor = AuthFailure.class)
    public TokenPair rotateRefreshToken(String rawToken) {
        String token = validateToken(rawToken);
        String oldHash = hashToken(token);
        List<RefreshRow> rows = jdbc.query("""
                SELECT family_id, user_id, expires_at, revoked_at
                FROM refresh_tokens WHERE token_hash = ?
                """, (rs, rowNum) -> new RefreshRow(
                rs.getObject("family_id", UUID.class), rs.getObject("user_id", UUID.class),
                instant(rs.getTimestamp("expires_at")), instant(rs.getTimestamp("revoked_at"))), oldHash);
        if (rows.isEmpty()) {
            throw new AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token is invalid");
        }
        RefreshRow existing = rows.getFirst();
        Instant now = clock.instant();
        if (existing.revokedAt() != null) {
            jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
                    timestamp(now), existing.familyId());
            throw new AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token reuse detected; sign in again");
        }
        if (!existing.expiresAt().isAfter(now)) {
            jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                    timestamp(now), oldHash);
            throw new AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token is invalid");
        }
        Account account = findAccountById(existing.userId());
        if (account == null || account.emailVerifiedAt() == null) {
            jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
                    timestamp(now), existing.familyId());
            throw new AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token is invalid");
        }
        Membership membership = findPrimaryMembership(account.userId());
        String newRaw = newOpaqueToken();
        String newHash = hashToken(newRaw);
        int rotated = jdbc.update("""
                UPDATE refresh_tokens SET revoked_at = ?, replaced_by_hash = ?
                WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?
                """, timestamp(now), newHash, oldHash, timestamp(now));
        if (rotated != 1) {
            jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
                    timestamp(now), existing.familyId());
            throw new AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token reuse detected; sign in again");
        }
        insertRefreshToken(newHash, existing.familyId(), account.userId(), now.plus(refreshTokenTtl), now);
        return new TokenPair(account.userId(), createAccessToken(account.userId(), membership, now), newRaw,
                existing.familyId(), membership, now.plus(accessTokenTtl));
    }

    @Transactional
    public void revokeRefreshToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > MAX_TOKEN_CHARS) {
            return;
        }
        jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                timestamp(clock.instant()), hashToken(rawToken));
    }

    @Transactional(noRollbackFor = AuthFailure.class)
    public void requestPasswordReset(String rawEmail) {
        Account account = findAccount(normalizeEmail(rawEmail));
        if (account == null || account.emailVerifiedAt() == null) {
            return;
        }
        String token = newOpaqueToken();
        Instant expires = clock.instant().plus(Duration.ofMinutes(30));
        jdbc.update("DELETE FROM password_reset_tokens WHERE user_id = ?", account.userId());
        jdbc.update("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                hashToken(token), account.userId(), timestamp(expires));
        emailDelivery.sendPasswordReset(account.email(), webBaseUrl + "/reset-password?token=" + token);
    }

    @Transactional(noRollbackFor = AuthFailure.class)
    public void confirmPasswordReset(String rawToken, String newPassword) {
        ensureBcryptLength(newPassword);
        String hash = hashToken(validateToken(rawToken));
        List<TokenOwner> rows = jdbc.query("""
                SELECT user_id, expires_at, consumed_at
                FROM password_reset_tokens WHERE token_hash = ?
                """, (rs, rowNum) -> new TokenOwner(
                rs.getObject("user_id", UUID.class), instant(rs.getTimestamp("expires_at")),
                instant(rs.getTimestamp("consumed_at"))), hash);
        if (rows.isEmpty()) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Password-reset link is invalid or expired");
        }
        TokenOwner owner = rows.getFirst();
        Instant now = clock.instant();
        if (owner.consumedAt() != null || !owner.expiresAt().isAfter(now)) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Password-reset link is invalid or expired");
        }
        int consumed = jdbc.update("""
                UPDATE password_reset_tokens SET consumed_at = ?
                WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?
                """, timestamp(now), hash, timestamp(now));
        if (consumed != 1) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Password-reset link is invalid or expired");
        }
        jdbc.update("UPDATE users SET password_hash = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?",
                passwordEncoder.encode(newPassword), owner.userId());
        jdbc.update("UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                timestamp(now), owner.userId());
    }

    private TokenPair mintTokenPair(UUID userId, Membership membership, UUID familyId) {
        Instant now = clock.instant();
        String refresh = newOpaqueToken();
        insertRefreshToken(hashToken(refresh), familyId, userId, now.plus(refreshTokenTtl), now);
        return new TokenPair(userId, createAccessToken(userId, membership, now), refresh, familyId,
                membership, now.plus(accessTokenTtl));
    }

    private void insertRefreshToken(String hash, UUID familyId, UUID userId, Instant expires, Instant issuedAt) {
        jdbc.update("""
                INSERT INTO refresh_tokens (token_hash, family_id, user_id, expires_at, issued_at)
                VALUES (?, ?, ?, ?, ?)
                """, hash, familyId, userId, timestamp(expires), timestamp(issuedAt));
    }

    private String createAccessToken(UUID userId, Membership membership, Instant now) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("pagepilot")
                .subject(userId.toString())
                .audience(List.of("pagepilot-api"))
                .issuedAt(now)
                .expiresAt(now.plus(accessTokenTtl))
                .id(UUID.randomUUID().toString())
                .claim("tenant_id", membership.tenantId().toString())
                .claim("role", membership.role())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private Membership findPrimaryMembership(UUID userId) {
        List<Membership> rows = jdbc.query("""
                SELECT tenant_id, role, t.name AS tenant_name
                FROM tenant_memberships m JOIN tenants t ON t.id = m.tenant_id
                WHERE user_id = ? ORDER BY m.created_at, m.tenant_id FETCH FIRST 1 ROWS ONLY
                """, (rs, rowNum) -> new Membership(
                rs.getObject("tenant_id", UUID.class), rs.getString("role"), rs.getString("tenant_name")), userId);
        if (rows.isEmpty()) {
            throw new AuthFailure(HttpStatus.FORBIDDEN, "Account has no active workspace");
        }
        return rows.getFirst();
    }

    private Account findAccount(String normalizedEmail) {
        List<Account> rows = jdbc.query("""
                SELECT id, first_name, last_name, email, password_hash, email_verified_at,
                    failed_login_count, locked_until
                FROM users WHERE email_normalized = ?
                """, (rs, rowNum) -> mapAccount(rs), normalizedEmail);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private Account findAccountById(UUID id) {
        List<Account> rows = jdbc.query("""
                SELECT id, first_name, last_name, email, password_hash, email_verified_at,
                    failed_login_count, locked_until
                FROM users WHERE id = ?
                """, (rs, rowNum) -> mapAccount(rs), id);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private static Account mapAccount(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Account(
                rs.getObject("id", UUID.class), rs.getString("first_name"), rs.getString("last_name"),
                rs.getString("email"), rs.getString("password_hash"),
                instant(rs.getTimestamp("email_verified_at")), rs.getInt("failed_login_count"),
                instant(rs.getTimestamp("locked_until")));
    }

    private static AuthFailure invalidCredentials() {
        return new AuthFailure(HttpStatus.UNAUTHORIZED, "Invalid email or password");
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
    }

    private static String validateToken(String token) {
        if (token == null || token.isBlank() || token.length() > MAX_TOKEN_CHARS
                || !token.matches("[A-Za-z0-9_-]{32,128}")) {
            throw new AuthFailure(HttpStatus.BAD_REQUEST, "Token is invalid or expired");
        }
        return token;
    }

    private static String newOpaqueToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hashToken(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }

    private static void ensureBcryptLength(String password) {
        if (password == null || password.codePointCount(0, password.length()) < 12
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must contain at least 12 characters and at most 72 UTF-8 bytes");
        }
    }

    private static java.sql.Timestamp timestamp(Instant instant) {
        return java.sql.Timestamp.from(instant);
    }

    private static Instant instant(java.sql.Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toInstant();
    }

    public record TokenPair(
            UUID userId,
            String accessToken,
            String refreshToken,
            UUID familyId,
            Membership membership,
            Instant accessExpiresAt) {
    }

    public record Membership(UUID tenantId, String role, String tenantName) {
    }

    private record Account(
            UUID userId,
            String firstName,
            String lastName,
            String email,
            String passwordHash,
            Instant emailVerifiedAt,
            int failedLoginCount,
            Instant lockedUntil) {
    }

    private record RefreshRow(UUID familyId, UUID userId, Instant expiresAt, Instant revokedAt) {
    }

    private record TokenOwner(UUID userId, Instant expiresAt, Instant consumedAt) {
    }

    public static final class AuthFailure extends RuntimeException {
        private final HttpStatus status;

        public AuthFailure(HttpStatus status, String message) {
            super(message);
            this.status = status;
        }

        public HttpStatus status() {
            return status;
        }
    }
}
