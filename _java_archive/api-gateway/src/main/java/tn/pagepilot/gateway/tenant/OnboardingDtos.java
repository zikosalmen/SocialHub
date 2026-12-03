package tn.pagepilot.gateway.tenant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class OnboardingDtos {
    private OnboardingDtos() {
    }

    public record SaveRequest(
            @NotBlank @Size(max = 120) String brandName,
            @NotBlank @Size(max = 500) String tone,
            @NotEmpty @Size(max = 5) List<@NotBlank @Size(max = 16) String> languages,
            @Size(max = 5000) String rules,
            @Size(max = 5000) String examples,
            @Size(max = 2000) String hours,
            @Size(max = 4000) String shippingPolicy,
            @Size(max = 4000) String returnPolicy,
            @NotNull @Size(max = 5) Set<@NotBlank @Size(max = 40) String> enabledServices) {
    }

    public record OnboardingResponse(
            String brandName,
            String tone,
            List<String> languages,
            String rules,
            String examples,
            String hours,
            String shippingPolicy,
            String returnPolicy,
            Set<String> enabledServices,
            Instant updatedAt) {
    }
}
