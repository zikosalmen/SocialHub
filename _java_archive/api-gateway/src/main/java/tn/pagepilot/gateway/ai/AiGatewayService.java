package tn.pagepilot.gateway.ai;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tn.pagepilot.ai.AiContext;
import tn.pagepilot.ai.AiProvider;
import tn.pagepilot.ai.AiProviderFactory;
import tn.pagepilot.ai.AiResult;
import tn.pagepilot.ai.GroundedAiEngine;
import tn.pagepilot.gateway.catalog.CatalogRepository;
import tn.pagepilot.gateway.meta.MetaConnectionRepository;
import tn.pagepilot.gateway.tenant.OnboardingDtos;
import tn.pagepilot.gateway.tenant.OnboardingRepository;

@Service
public class AiGatewayService {
    private final CatalogRepository catalogRepository;
    private final OnboardingRepository onboardingRepository;
    private final MetaConnectionRepository metaRepository;
    private final GroundedAiEngine defaultAiEngine;
    private final Clock clock;
    private final JdbcTemplate jdbc;

    @Autowired
    public AiGatewayService(
            CatalogRepository catalogRepository,
            OnboardingRepository onboardingRepository,
            MetaConnectionRepository metaRepository,
            GroundedAiEngine aiEngine,
            Clock clock,
            @Autowired(required = false) JdbcTemplate jdbc) {
        this.catalogRepository = catalogRepository;
        this.onboardingRepository = onboardingRepository;
        this.metaRepository = metaRepository;
        this.defaultAiEngine = aiEngine;
        this.clock = clock;
        this.jdbc = jdbc;
    }

    public AiGatewayService(
            CatalogRepository catalogRepository,
            OnboardingRepository onboardingRepository,
            MetaConnectionRepository metaRepository,
            GroundedAiEngine aiEngine,
            Clock clock) {
        this(catalogRepository, onboardingRepository, metaRepository, aiEngine, clock, null);
    }

    public List<AiGatewayDtos.InboxEventItem> listInboxEvents(UUID tenantId, int limit) {
        Instant now = clock.instant();
        return metaRepository.findEventsByTenant(tenantId, limit).stream()
                .map(event -> {
                    boolean withinWindow = event.replyWindowExpiresAt() == null || event.replyWindowExpiresAt().isAfter(now);
                    return new AiGatewayDtos.InboxEventItem(
                            event.id(),
                            event.pageId(),
                            event.externalItemId(),
                            event.senderId(),
                            event.eventType(),
                            event.body(),
                            event.occurredAt(),
                            event.replyWindowExpiresAt(),
                            withinWindow,
                            null, // Sent info is tracked on completion
                            null);
                })
                .toList();
    }

    public AiGatewayDtos.DraftReplyResponse draftReplyForEvent(UUID tenantId, UUID eventId, String requestedLanguage) {
        MetaConnectionRepository.MetaWebhookEvent event = metaRepository.findEventById(tenantId, eventId);
        if (event == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found in this workspace");
        }
        AiContext context = resolveAiContext(tenantId);
        String language = (requestedLanguage != null && !requestedLanguage.isBlank())
                ? requestedLanguage.strip()
                : (context.languages().isEmpty() ? "fr" : context.languages().getFirst());

        GroundedAiEngine engine = resolveAiEngine(tenantId);
        AiResult result = engine.draftReply(context, event.body(), language);
        return new AiGatewayDtos.DraftReplyResponse(
                result.status(),
                result.reply(),
                result.confidence(),
                result.evidenceProductIds(),
                result.provider(),
                result.model());
    }

    public AiGatewayDtos.GeneratePostResponse generatePostDrafts(UUID tenantId, AiGatewayDtos.GeneratePostRequest request) {
        AiContext context = resolveAiContext(tenantId);
        GroundedAiEngine engine = resolveAiEngine(tenantId);
        AiResult result = engine.generatePostDrafts(
                context,
                request.objective(),
                request.language(),
                request.productIds(),
                request.variantCount());

        List<AiGatewayDtos.PostVariantItem> variants = result.variants().stream()
                .map(v -> new AiGatewayDtos.PostVariantItem(v.variantId(), v.body(), v.evidenceProductIds()))
                .toList();

        return new AiGatewayDtos.GeneratePostResponse(
                result.status(),
                variants,
                result.confidence(),
                result.evidenceProductIds(),
                result.provider(),
                result.model());
    }

    private GroundedAiEngine resolveAiEngine(UUID tenantId) {
        if (jdbc != null && tenantId != null) {
            try {
                var rows = jdbc.queryForList(
                        "SELECT ai_provider, ai_api_key, ai_model FROM tenants WHERE id = ?",
                        tenantId);
                if (!rows.isEmpty()) {
                    var row = rows.getFirst();
                    String apiKey = (String) row.get("ai_api_key");
                    if (apiKey != null && !apiKey.isBlank()) {
                        String provider = (String) row.get("ai_provider");
                        String model = (String) row.get("ai_model");
                        AiProvider customProvider = AiProviderFactory.create(provider, apiKey, null, model);
                        return new GroundedAiEngine(customProvider);
                    }
                }
            } catch (Exception ignored) {
                // Fallback to default engine
            }
        }
        return defaultAiEngine;
    }

    private AiContext resolveAiContext(UUID tenantId) {
        var catalogOpt = catalogRepository.findCatalogue(tenantId);
        if (catalogOpt.isEmpty() || catalogOpt.get().xml().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No product catalogue imported for this workspace yet");
        }
        OnboardingDtos.OnboardingResponse onboarding = onboardingRepository.find(tenantId);
        String brandName = onboarding == null ? "Notre Boutique" : onboarding.brandName();
        String tone = onboarding == null ? "Professionnel et convivial" : onboarding.tone();
        List<String> languages = onboarding == null || onboarding.languages() == null || onboarding.languages().isEmpty()
                ? List.of("fr", "en", "ar")
                : onboarding.languages();
        String rules = onboarding == null ? "" : onboarding.rules();
        String examples = onboarding == null ? "" : onboarding.examples();
        String hours = onboarding == null ? "" : onboarding.hours();
        String shipping = onboarding == null ? "" : onboarding.shippingPolicy();
        String returns = onboarding == null ? "" : onboarding.returnPolicy();

        return new AiContext(
                brandName,
                tone,
                languages,
                rules,
                examples,
                hours,
                shipping,
                returns,
                catalogOpt.get().xml());
    }
}
