package tn.pagepilot.gateway.tenant;

import jakarta.validation.Valid;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/onboarding")
public final class OnboardingController {
    private static final Set<String> SERVICE_IDS = Set.of(
            "MESSENGER_REPLIES", "COMMENT_REPLIES", "POST_GENERATION", "SCHEDULING", "REPORTS");
    private static final Pattern LANGUAGE_TAG = Pattern.compile("[a-zA-Z]{2}(?:-[a-zA-Z0-9]{2,8})?");

    private final TenantContextResolver tenants;
    private final OnboardingRepository onboarding;

    public OnboardingController(TenantContextResolver tenants, OnboardingRepository onboarding) {
        this.tenants = tenants;
        this.onboarding = onboarding;
    }

    @GetMapping
    public ResponseEntity<OnboardingDtos.OnboardingResponse> get(
            @AuthenticationPrincipal Jwt jwt) {
        TenantContextResolver.TenantContext context = tenants.require(jwt);
        OnboardingDtos.OnboardingResponse saved = onboarding.find(context.tenantId());
        if (saved == null) {
            saved = new OnboardingDtos.OnboardingResponse(
                    "", "", java.util.List.of("fr"), "", "", "", "", "", Set.of(), null);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(saved);
    }

    @PutMapping
    public ResponseEntity<OnboardingDtos.OnboardingResponse> save(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody OnboardingDtos.SaveRequest request) {
        TenantContextResolver.TenantContext context = tenants.requireManager(jwt);
        validateOptions(request);
        onboarding.save(context.tenantId(), request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(onboarding.find(context.tenantId()));
    }

    private static void validateOptions(OnboardingDtos.SaveRequest request) {
        boolean invalidLanguage = request.languages().stream()
                .map(String::strip)
                .anyMatch(language -> !LANGUAGE_TAG.matcher(language).matches());
        boolean invalidService = !SERVICE_IDS.containsAll(request.enabledServices());
        if (invalidLanguage || invalidService) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Languages or enabled service identifiers are invalid");
        }
    }
}
