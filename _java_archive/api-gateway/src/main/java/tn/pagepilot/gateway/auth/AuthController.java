package tn.pagepilot.gateway.auth;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public final class AuthController {
    private static final String ACCESS_COOKIE = "PP_ACCESS";
    private static final String REFRESH_COOKIE = "PP_REFRESH";

    private final AuthService authService;
    private final Clock clock;
    private final boolean secureCookies;
    private final Duration refreshTokenTtl;

    public AuthController(
            AuthService authService,
            Clock clock,
            @Value("${pagepilot.auth.cookie-secure:true}") boolean secureCookies,
            @Value("${pagepilot.auth.refresh-token-ttl:P60D}") String refreshTokenTtl) {
        this.authService = authService;
        this.clock = clock;
        this.secureCookies = secureCookies;
        this.refreshTokenTtl = Duration.parse(refreshTokenTtl);
    }

    @GetMapping("/csrf")
    public AuthDtos.CsrfResponse csrf(CsrfToken csrfToken, HttpServletRequest request, HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        String rawCookieToken = request.getCookies() == null ? null : java.util.Arrays.stream(request.getCookies())
                .filter(cookie -> "XSRF-TOKEN".equals(cookie.getName()))
                .map(jakarta.servlet.http.Cookie::getValue)
                .findFirst().orElse(null);
        if (rawCookieToken == null) {
            rawCookieToken = response.getHeaders(HttpHeaders.SET_COOKIE).stream()
                    .filter(value -> value.startsWith("XSRF-TOKEN="))
                    .map(value -> value.substring("XSRF-TOKEN=".length()).split(";", 2)[0])
                    .findFirst().orElse(null);
        }
        if (rawCookieToken == null || rawCookieToken.isBlank()) {
            // Force the deferred token to be generated so the repository stores a cookie.
            csrfToken.getToken();
            rawCookieToken = response.getHeaders(HttpHeaders.SET_COOKIE).stream()
                    .filter(value -> value.startsWith("XSRF-TOKEN="))
                    .map(value -> value.substring("XSRF-TOKEN=".length()).split(";", 2)[0])
                    .findFirst().orElse(csrfToken.getToken());
        }
        return new AuthDtos.CsrfResponse(csrfToken.getHeaderName(), rawCookieToken);
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.MessageResponse> register(@Valid @RequestBody AuthDtos.RegisterRequest request) {
        try {
            authService.register(request);
        } catch (org.springframework.dao.DuplicateKeyException duplicate) {
            // Return the same result for a new and an existing address to avoid account enumeration.
        }
        return ResponseEntity.accepted()
                .cacheControl(CacheControl.noStore())
                .body(new AuthDtos.MessageResponse(
                        "If this address can be registered, a verification email will be sent."));
    }

    @PostMapping("/verify-email")
    public AuthDtos.MessageResponse verifyEmail(@Valid @RequestBody AuthDtos.EmailTokenRequest request) {
        authService.verifyEmail(request.token());
        return new AuthDtos.MessageResponse("Email verified. You can now sign in.");
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.SessionResponse> login(
            @Valid @RequestBody AuthDtos.LoginRequest request,
            HttpServletResponse response) {
        AuthService.TokenPair pair = authService.login(request);
        return sessionResponse(pair, response);
    }

    @PostMapping("/demo")
    public ResponseEntity<AuthDtos.SessionResponse> demo(HttpServletResponse response) {
        AuthService.TokenPair pair = authService.createDemoSession();
        return sessionResponse(pair, response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthDtos.SessionResponse> refresh(
            @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletResponse response) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new AuthService.AuthFailure(HttpStatus.UNAUTHORIZED, "Refresh token is missing");
        }
        AuthService.TokenPair pair = authService.rotateRefreshToken(refreshToken);
        return sessionResponse(pair, response);
    }

    @PostMapping("/logout")
    public ResponseEntity<AuthDtos.MessageResponse> logout(
            @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletResponse response) {
        authService.revokeRefreshToken(refreshToken);
        clearCookie(response, ACCESS_COOKIE);
        clearCookie(response, REFRESH_COOKIE);
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        return ResponseEntity.ok(new AuthDtos.MessageResponse("Signed out"));
    }

    @PostMapping("/password-reset/request")
    public ResponseEntity<AuthDtos.MessageResponse> requestPasswordReset(
            @Valid @RequestBody AuthDtos.PasswordResetRequest request) {
        authService.requestPasswordReset(request.email());
        return ResponseEntity.accepted()
                .cacheControl(CacheControl.noStore())
                .body(new AuthDtos.MessageResponse(
                        "If a verified account exists for this address, a reset email will be sent."));
    }

    @PostMapping("/password-reset/confirm")
    public AuthDtos.MessageResponse confirmPasswordReset(
            @Valid @RequestBody AuthDtos.PasswordResetConfirmRequest request) {
        authService.confirmPasswordReset(request.token(), request.newPassword());
        return new AuthDtos.MessageResponse("Password changed. Sign in again.");
    }

    private ResponseEntity<AuthDtos.SessionResponse> sessionResponse(
            AuthService.TokenPair pair,
            HttpServletResponse response) {
        Duration accessAge = Duration.between(clock.instant(), pair.accessExpiresAt());
        ResponseCookie accessCookie = ResponseCookie.from(ACCESS_COOKIE, pair.accessToken())
                .httpOnly(true)
                .secure(secureCookies)
                .sameSite("Strict")
                .path("/")
                .maxAge(accessAge.isNegative() ? Duration.ZERO : accessAge)
                .build();
        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE, pair.refreshToken())
                .httpOnly(true)
                .secure(secureCookies)
                .sameSite("Strict")
                .path("/api/auth")
                .maxAge(refreshTokenTtl)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, accessCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        AuthDtos.SessionResponse body = new AuthDtos.SessionResponse(
                pair.userId().toString(), pair.membership().tenantId().toString(),
                pair.membership().role(), pair.accessExpiresAt());
        return ResponseEntity.ok().body(body);
    }

    private void clearCookie(HttpServletResponse response, String name) {
        String path = REFRESH_COOKIE.equals(name) ? "/api/auth" : "/";
        ResponseCookie cookie = ResponseCookie.from(name, "")
                .httpOnly(true)
                .secure(secureCookies)
                .sameSite("Strict")
                .path(path)
                .maxAge(Duration.ZERO)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
