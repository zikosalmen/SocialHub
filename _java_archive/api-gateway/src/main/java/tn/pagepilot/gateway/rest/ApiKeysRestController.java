package tn.pagepilot.gateway.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import tn.pagepilot.gateway.meta.MetaConnectionRepository;
import tn.pagepilot.gateway.meta.MetaGraphPort;
import tn.pagepilot.gateway.meta.MetaProperties;
import tn.pagepilot.gateway.meta.MetaTokenCipher;
import tn.pagepilot.gateway.tenant.TenantContextResolver;

/**
 * REST endpoint for configuring API keys (AI Provider key & Meta Facebook Graph API token).
 * Supports both JSON and XML representations.
 */
@RestController
@RequestMapping("/api/config/keys")
public class ApiKeysRestController {

    private final JdbcTemplate jdbc;
    private final TenantContextResolver tenants;
    private final MetaTokenCipher tokenCipher;
    private final MetaConnectionRepository metaRepo;
    private final MetaProperties metaProperties;
    private final ObjectMapper json;
    private final HttpClient httpClient;

    public ApiKeysRestController(
            JdbcTemplate jdbc,
            TenantContextResolver tenants,
            MetaTokenCipher tokenCipher,
            MetaConnectionRepository metaRepo,
            MetaProperties metaProperties,
            ObjectMapper json) {
        this.jdbc = jdbc;
        this.tenants = tenants;
        this.tokenCipher = tokenCipher;
        this.metaRepo = metaRepo;
        this.metaProperties = metaProperties;
        this.json = json;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    /**
     * GET /api/config/keys
     * Returns current key status, masked keys, and chosen models.
     */
    @GetMapping(produces = { MediaType.APPLICATION_JSON_VALUE, MediaType.APPLICATION_XML_VALUE })
    public ResponseEntity<?> getKeysConfig(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "Accept", defaultValue = MediaType.APPLICATION_JSON_VALUE) String accept) {
        var tenant = tenants.require(jwt);
        var rows = jdbc.queryForList(
                "SELECT ai_provider, ai_api_key, ai_model, meta_access_token, meta_page_id, meta_page_name FROM tenants WHERE id = ?",
                tenant.tenantId());

        String aiProvider = "gemini";
        String aiModel = "gemini-1.5-flash";
        String aiKeyMasked = "";
        boolean aiKeyConfigured = false;

        String metaTokenMasked = "";
        boolean metaTokenConfigured = false;
        String metaPageId = "";
        String metaPageName = "";

        if (!rows.isEmpty()) {
            var row = rows.getFirst();
            aiProvider = row.get("ai_provider") != null ? (String) row.get("ai_provider") : "gemini";
            aiModel = row.get("ai_model") != null ? (String) row.get("ai_model") : "gemini-1.5-flash";
            String rawAiKey = (String) row.get("ai_api_key");
            if (rawAiKey != null && !rawAiKey.isBlank()) {
                aiKeyConfigured = true;
                aiKeyMasked = maskKey(rawAiKey);
            }

            String rawMetaToken = (String) row.get("meta_access_token");
            if (rawMetaToken != null && !rawMetaToken.isBlank()) {
                metaTokenConfigured = true;
                metaTokenMasked = maskKey(rawMetaToken);
            }
            metaPageId = row.get("meta_page_id") != null ? (String) row.get("meta_page_id") : "";
            metaPageName = row.get("meta_page_name") != null ? (String) row.get("meta_page_name") : "";
        }

        if (accept.contains("xml")) {
            String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                    + "<apiKeysConfig>"
                    + "<aiProvider>" + escapeXml(aiProvider) + "</aiProvider>"
                    + "<aiModel>" + escapeXml(aiModel) + "</aiModel>"
                    + "<aiKeyConfigured>" + aiKeyConfigured + "</aiKeyConfigured>"
                    + "<aiKeyMasked>" + escapeXml(aiKeyMasked) + "</aiKeyMasked>"
                    + "<metaTokenConfigured>" + metaTokenConfigured + "</metaTokenConfigured>"
                    + "<metaTokenMasked>" + escapeXml(metaTokenMasked) + "</metaTokenMasked>"
                    + "<metaPageId>" + escapeXml(metaPageId) + "</metaPageId>"
                    + "<metaPageName>" + escapeXml(metaPageName) + "</metaPageName>"
                    + "</apiKeysConfig>";
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_XML).body(xml);
        }

        return ResponseEntity.ok(Map.of(
                "aiProvider", aiProvider,
                "aiModel", aiModel,
                "aiKeyConfigured", aiKeyConfigured,
                "aiKeyMasked", aiKeyMasked,
                "metaTokenConfigured", metaTokenConfigured,
                "metaTokenMasked", metaTokenMasked,
                "metaPageId", metaPageId,
                "metaPageName", metaPageName));
    }

    /**
     * PUT /api/config/keys
     * Updates AI and Meta API configuration.
     */
    @PutMapping(consumes = { MediaType.APPLICATION_JSON_VALUE, MediaType.APPLICATION_XML_VALUE },
                produces = { MediaType.APPLICATION_JSON_VALUE, MediaType.APPLICATION_XML_VALUE })
    public ResponseEntity<?> updateKeysConfig(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body,
            @RequestHeader(value = "Accept", defaultValue = MediaType.APPLICATION_JSON_VALUE) String accept) {
        var tenant = tenants.requireManager(jwt);

        var rows = jdbc.queryForList(
                "SELECT ai_provider, ai_api_key, ai_model, meta_access_token, meta_page_id, meta_page_name FROM tenants WHERE id = ?",
                tenant.tenantId());

        String existingAiKey = rows.isEmpty() ? null : (String) rows.getFirst().get("ai_api_key");
        String existingMetaToken = rows.isEmpty() ? null : (String) rows.getFirst().get("meta_access_token");

        String aiProvider = body.containsKey("aiProvider") ? String.valueOf(body.get("aiProvider")).strip() : "gemini";
        String aiModel = body.containsKey("aiModel") ? String.valueOf(body.get("aiModel")).strip() : "gemini-1.5-flash";

        String aiApiKey = body.containsKey("aiApiKey") ? String.valueOf(body.get("aiApiKey")).strip() : "";
        if (aiApiKey.isBlank() || aiApiKey.startsWith("***") || aiApiKey.contains("...")) {
            aiApiKey = existingAiKey;
        }

        String metaAccessToken = body.containsKey("metaAccessToken") ? String.valueOf(body.get("metaAccessToken")).strip() : "";
        if (metaAccessToken.isBlank() || metaAccessToken.startsWith("***") || metaAccessToken.contains("...")) {
            metaAccessToken = existingMetaToken;
        }

        String metaPageId = body.containsKey("metaPageId") ? String.valueOf(body.get("metaPageId")).strip() : "";
        String metaPageName = body.containsKey("metaPageName") ? String.valueOf(body.get("metaPageName")).strip() : "";

        // Si le jeton est fourni mais l'ID de Page est vide, auto-découverte via Meta Graph API /me
        if (metaAccessToken != null && !metaAccessToken.isBlank() && metaPageId.isBlank()) {
            try {
                String baseUrl = resolveMetaBaseUrl(metaAccessToken);
                String version = metaProperties.graphVersion() != null ? metaProperties.graphVersion() : "v27.0";
                HttpRequest meReq = HttpRequest.newBuilder()
                        .uri(URI.create(baseUrl + "/" + version + "/me?fields=id,name&access_token=" + metaAccessToken))
                        .timeout(Duration.ofSeconds(6))
                        .header("Accept", "application/json")
                        .GET()
                        .build();
                HttpResponse<String> meResp = httpClient.send(meReq, HttpResponse.BodyHandlers.ofString());
                if (meResp.statusCode() == 200) {
                    JsonNode meJson = json.readTree(meResp.body());
                    if (meJson.has("id")) {
                        metaPageId = meJson.get("id").asText();
                    }
                    if (metaPageName.isBlank() && meJson.has("name")) {
                        metaPageName = meJson.get("name").asText();
                    }
                }
            } catch (Exception ignored) {
                // Ignore silent fallback
            }
        }

        // Update tenants table
        jdbc.update("""
                UPDATE tenants
                SET ai_provider = ?,
                    ai_api_key = ?,
                    ai_model = ?,
                    meta_access_token = ?,
                    meta_page_id = ?,
                    meta_page_name = ?
                WHERE id = ?
                """,
                aiProvider,
                aiApiKey,
                aiModel,
                metaAccessToken,
                metaPageId,
                metaPageName,
                tenant.tenantId());

        // Connect Facebook Page into meta_pages if token & pageId are set
        if (metaAccessToken != null && !metaAccessToken.isBlank() && metaPageId != null && !metaPageId.isBlank()) {
            try {
                String encryptedToken = tokenCipher.encrypt(metaAccessToken);
                String pageName = (metaPageName != null && !metaPageName.isBlank()) ? metaPageName : "Page " + metaPageId;
                metaRepo.connectPage(
                        tenant.tenantId(),
                        tenant.userId(),
                        new MetaGraphPort.PageAccess(metaPageId, pageName, metaAccessToken, null),
                        encryptedToken,
                        Instant.now());
            } catch (Exception ex) {
                // Ignore duplicate or connection edge case, credentials remain saved in tenant
            }
        }

        if (accept.contains("xml")) {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_XML)
                    .body("<?xml version=\"1.0\" encoding=\"UTF-8\"?><result><status>OK</status><message>Configuration enregistrée</message></result>");
        }

        return ResponseEntity.ok(Map.of("status", "OK", "message", "Configuration enregistrée avec succès"));
    }

    /**
     * GET /api/config/keys/models?provider=gemini
     * Fetches the list of available AI models dynamically from the actual API.
     * Uses the stored API key (or one provided in query params for first-time setup).
     */
    @GetMapping(value = "/models", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> listModels(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(name = "provider", defaultValue = "gemini") String provider,
            @RequestParam(name = "apiKey", required = false) String apiKeyParam) {

        var tenant = tenants.require(jwt);

        // Resolve API key: use query param if given, else load stored key
        String apiKey = (apiKeyParam != null && !apiKeyParam.isBlank()
                && !apiKeyParam.startsWith("***") && !apiKeyParam.contains("..."))
                ? apiKeyParam.strip()
                : null;

        if (apiKey == null) {
            var rows = jdbc.queryForList("SELECT ai_api_key, ai_provider FROM tenants WHERE id = ?", tenant.tenantId());
            if (!rows.isEmpty() && rows.getFirst().get("ai_api_key") != null) {
                apiKey = (String) rows.getFirst().get("ai_api_key");
            }
        }

        if ("demo".equals(provider)) {
            return ResponseEntity.ok(Map.of(
                    "models", java.util.List.of(
                            Map.of("id", "demo-model", "label", "Simulateur Démo Local", "description", "Sans API — simulateur interne PagePilot")),
                    "source", "local"));
        }

        if (apiKey == null || apiKey.isBlank()) {
            return ResponseEntity.ok(Map.of(
                    "models", geminiDefaultModels(),
                    "source", "default",
                    "note", "Clé API non configurée — liste par défaut affichée"));
        }

        try {
            if ("gemini".equals(provider)) {
                return fetchGeminiModels(apiKey);
            } else if ("openai".equals(provider)) {
                return fetchOpenAiModels(apiKey);
            } else {
                return ResponseEntity.badRequest().body(Map.of("error", "Fournisseur inconnu : " + provider));
            }
        } catch (Exception ex) {
            // Fallback to default list on network error
            return ResponseEntity.ok(Map.of(
                    "models", "gemini".equals(provider) ? geminiDefaultModels() : openaiDefaultModels(),
                    "source", "default",
                    "note", "Erreur réseau — liste par défaut : " + ex.getMessage()));
        }
    }

    private ResponseEntity<?> fetchGeminiModels(String apiKey) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models?key=" + apiKey + "&pageSize=50"))
                .timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());

        if (resp.statusCode() == 200) {
            JsonNode root = json.readTree(resp.body());
            JsonNode modelsNode = root.has("models") ? root.get("models") : json.createArrayNode();

            List<Map<String, String>> models = new ArrayList<>();
            for (JsonNode m : modelsNode) {
                String name = m.has("name") ? m.get("name").asText() : "";
                // name = "models/gemini-1.5-flash" → extract short id
                String modelId = name.startsWith("models/") ? name.substring("models/".length()) : name;

                // Only include generation models (exclude embedding models, etc.)
                if (!modelId.contains("embedding") && !modelId.contains("aqa") && !modelId.isBlank()) {
                    String displayName = m.has("displayName") ? m.get("displayName").asText() : modelId;
                    String description = m.has("description") ? m.get("description").asText() : "";
                    // Limit description length for UI
                    if (description.length() > 100) description = description.substring(0, 97) + "...";

                    models.add(Map.of(
                            "id", modelId,
                            "label", displayName.isBlank() ? modelId : displayName,
                            "description", description));
                }
            }

            // Sort: gemini-2.x first, then 1.5, then others
            models.sort((a, b) -> {
                String idA = a.get("id");
                String idB = b.get("id");
                // Prioritize flash variants (fastest/recommended)
                boolean aFlash = idA.contains("flash");
                boolean bFlash = idB.contains("flash");
                if (aFlash != bFlash) return bFlash ? 1 : -1;
                return idB.compareTo(idA); // descending by name (newer first)
            });

            return ResponseEntity.ok(Map.of("models", models, "source", "live", "count", models.size()));
        } else {
            // Invalid key but reachable: return fallback + error message
            JsonNode err = json.readTree(resp.body());
            String msg = err.path("error").path("message").asText("Clé API invalide");
            return ResponseEntity.ok(Map.of(
                    "models", geminiDefaultModels(),
                    "source", "default",
                    "note", "Clé invalide (" + resp.statusCode() + ") : " + msg));
        }
    }

    private ResponseEntity<?> fetchOpenAiModels(String apiKey) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("https://api.openai.com/v1/models"))
                .timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .GET()
                .build();

        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());

        if (resp.statusCode() == 200) {
            JsonNode root = json.readTree(resp.body());
            JsonNode dataNode = root.has("data") ? root.get("data") : json.createArrayNode();

            List<Map<String, String>> models = new ArrayList<>();
            for (JsonNode m : dataNode) {
                String modelId = m.has("id") ? m.get("id").asText() : "";
                // Only keep GPT models (exclude fine-tuned, whisper, dall-e, etc.)
                if (modelId.startsWith("gpt-") && !modelId.contains("instruct") && !modelId.contains("0301") && !modelId.contains("0314")) {
                    models.add(Map.of("id", modelId, "label", modelId, "description", ""));
                }
            }

            // Sort descending (gpt-4o before gpt-3.5)
            models.sort((a, b) -> b.get("id").compareTo(a.get("id")));

            return ResponseEntity.ok(Map.of("models", models, "source", "live", "count", models.size()));
        } else {
            return ResponseEntity.ok(Map.of(
                    "models", openaiDefaultModels(),
                    "source", "default",
                    "note", "Clé OpenAI invalide ou expirée (HTTP " + resp.statusCode() + ")"));
        }
    }

    private static List<Map<String, String>> geminiDefaultModels() {
        return List.of(
                Map.of("id", "gemini-2.0-flash", "label", "gemini-2.0-flash", "description", "Nouvelle génération, rapide"),
                Map.of("id", "gemini-1.5-flash", "label", "gemini-1.5-flash", "description", "Ultra rapide & Recommandé — gratuit 15 req/min"),
                Map.of("id", "gemini-1.5-pro", "label", "gemini-1.5-pro", "description", "Raisonnement avancé")
        );
    }

    private static List<Map<String, String>> openaiDefaultModels() {
        return List.of(
                Map.of("id", "gpt-4o", "label", "gpt-4o", "description", "Modèle complet"),
                Map.of("id", "gpt-4o-mini", "label", "gpt-4o-mini", "description", "Économique & Efficace")
        );
    }

    /**
     * POST /api/config/keys/test-ai
     * Tests AI API key validity against Google Gemini or OpenAI.
     */
    @PostMapping(value = "/test-ai", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> testAiKey(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, String> body) {
        var tenant = tenants.require(jwt);

        String provider = body.getOrDefault("provider", "gemini").strip().toLowerCase();
        String apiKey = body.getOrDefault("apiKey", "").strip();
        String model = body.getOrDefault("model", "").strip();

        if (apiKey.isBlank() || apiKey.startsWith("***") || apiKey.contains("...")) {
            var rows = jdbc.queryForList("SELECT ai_api_key, ai_model FROM tenants WHERE id = ?", tenant.tenantId());
            if (!rows.isEmpty() && rows.getFirst().get("ai_api_key") != null) {
                apiKey = (String) rows.getFirst().get("ai_api_key");
                if (model.isBlank() && rows.getFirst().get("ai_model") != null) {
                    model = (String) rows.getFirst().get("ai_model");
                }
            }
        }

        // Fallback model si vide ou invalide
        if (model.isBlank()) {
            model = "gemini".equals(provider) ? "gemini-1.5-flash" : "gpt-4o-mini";
        }
        if (model.startsWith("models/")) {
            model = model.substring("models/".length());
        }

        if (apiKey == null || apiKey.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "Aucune clé API fournie ou enregistrée."));
        }

        if ("demo".equals(provider)) {
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Mode Démo actif (simulateur interne PagePilot)."));
        }

        try {
            HttpRequest request;
            if ("gemini".equals(provider)) {
                // ── Gemini natif : generateContent (compatible avec TOUS les modèles live) ──
                // Les modèles nommés "xxx-exp" ou "xxx-latest" ne fonctionnent qu'avec cet endpoint.
                String testPayload = json.writeValueAsString(Map.of(
                        "contents", java.util.List.of(Map.of(
                                "parts", java.util.List.of(Map.of("text", "OK"))))));
                request = HttpRequest.newBuilder()
                        .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/"
                                + model + ":generateContent?key=" + apiKey))
                        .timeout(Duration.ofSeconds(10))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(testPayload))
                        .build();
            } else {
                // ── OpenAI : endpoint standard ──
                String testPayload = json.writeValueAsString(Map.of(
                        "model", model,
                        "messages", java.util.List.of(Map.of("role", "user", "content", "OK")),
                        "max_tokens", 5));
                request = HttpRequest.newBuilder()
                        .uri(URI.create("https://api.openai.com/v1/chat/completions"))
                        .timeout(Duration.ofSeconds(10))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + apiKey)
                        .POST(HttpRequest.BodyPublishers.ofString(testPayload))
                        .build();
            }

            HttpResponse<String> resp = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (resp.statusCode() == 200) {
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "message", "✅ Connexion réussie ! L'API " + ("gemini".equals(provider) ? "Google Gemini" : "OpenAI") + " a répondu correctement avec le modèle « " + model + " ».",
                        "provider", provider,
                        "model", model));
            } else {
                String errorMsg = "";
                try {
                    JsonNode errNode = json.readTree(resp.body());
                    errorMsg = errNode.path("error").path("message").asText("");
                } catch (Exception ignored) {}

                String diagnostic;
                if (resp.statusCode() == 404) {
                    diagnostic = "Le modèle « " + model + " » est introuvable ou non supporté (HTTP 404)."
                            + (errorMsg.isBlank() ? " Veuillez sélectionner un autre modèle dans la liste déroulante ci-dessus." : " (" + errorMsg + ")");
                } else if (resp.statusCode() == 400 || resp.statusCode() == 401 || resp.statusCode() == 403) {
                    diagnostic = "Clé API invalide ou permissions insuffisantes (HTTP " + resp.statusCode() + ")"
                            + (errorMsg.isBlank() ? "" : " : " + errorMsg);
                } else {
                    diagnostic = "Erreur API " + provider.toUpperCase() + " (HTTP " + resp.statusCode() + ")"
                            + (errorMsg.isBlank() ? "" : " : " + errorMsg);
                }
                return ResponseEntity.ok(Map.of(
                        "success", false,
                        "message", "❌ " + diagnostic));
            }
        } catch (Exception ex) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "message", "Erreur réseau lors du test : " + ex.getMessage()));
        }
    }

    /**
     * POST /api/config/keys/test-meta
     * Tests Meta Graph API Page Access Token and Page ID with specialized diagnostics.
     * Identifies specifically whether an issue comes from the Token or the Page ID.
     * Automatically retrieves Page ID and Page Name if not provided.
     */
    @PostMapping(value = "/test-meta", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> testMetaKey(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, String> body) {
        var tenant = tenants.require(jwt);

        String token = body.getOrDefault("accessToken", "").strip();
        String pageId = body.getOrDefault("pageId", "").strip();

        if (token.isBlank() || token.startsWith("***") || token.contains("...")) {
            var rows = jdbc.queryForList("SELECT meta_access_token, meta_page_id FROM tenants WHERE id = ?", tenant.tenantId());
            if (!rows.isEmpty()) {
                if (token.isBlank() && rows.getFirst().get("meta_access_token") != null) {
                    token = (String) rows.getFirst().get("meta_access_token");
                }
                if (pageId.isBlank() && rows.getFirst().get("meta_page_id") != null) {
                    pageId = (String) rows.getFirst().get("meta_page_id");
                }
            }
        }

        if (token == null || token.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "errorTarget", "token",
                    "message", "Veuillez fournir le Jeton d'accès de Page (Page Access Token)."));
        }

        try {
            String baseUrl = resolveMetaBaseUrl(token);
            String version = metaProperties.graphVersion() != null ? metaProperties.graphVersion() : "v27.0";

            // -------------------------------------------------------------
            // ÉTAPE 1 : Valider le Jeton auprès de Meta (/me)
            // Permet de déterminer avec certitude si le Jeton est valide ou expiré
            // -------------------------------------------------------------
            String meUrl = baseUrl + "/" + version + "/me?fields=id,name&access_token=" + token;

            HttpRequest meRequest = HttpRequest.newBuilder()
                    .uri(URI.create(meUrl))
                    .timeout(Duration.ofSeconds(6))
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> meResp = httpClient.send(meRequest, HttpResponse.BodyHandlers.ofString());

            if (meResp.statusCode() != 200) {
                // Le problème vient À 100% du Jeton d'accès !
                String errorDetail = parseMetaError(meResp.body());
                return ResponseEntity.ok(Map.of(
                        "success", false,
                        "errorTarget", "token",
                        "message", "❌ Problème de Jeton : Le Jeton d'accès est invalide ou expiré. (" + errorDetail + ")"));
            }

            // Le Jeton est parfaitement valide !
            JsonNode meJson = json.readTree(meResp.body());
            String autoPageId = meJson.has("id") ? meJson.get("id").asText() : "";
            String autoPageName = meJson.has("name") ? meJson.get("name").asText() : "Page Facebook";

            // Si l'utilisateur n'a pas saisi d'ID de Page (ou a saisi le même ID) :
            if (pageId.isBlank() || pageId.equals(autoPageId)) {
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "message", "✅ Jeton validé avec succès ! Page Facebook détectée : " + autoPageName + " (ID: " + autoPageId + ")",
                        "pageId", autoPageId,
                        "pageName", autoPageName));
            }

            // Si l'utilisateur a saisi un ID différent de celui renvoyé par le jeton :
            // On teste cet ID spécifique
            String pageUrl = baseUrl + "/" + version + "/" + pageId + "?fields=id,name&access_token=" + token;
            HttpRequest pageRequest = HttpRequest.newBuilder()
                    .uri(URI.create(pageUrl))
                    .timeout(Duration.ofSeconds(6))
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> pageResp = httpClient.send(pageRequest, HttpResponse.BodyHandlers.ofString());

            if (pageResp.statusCode() == 200) {
                JsonNode pageJson = json.readTree(pageResp.body());
                String returnedName = pageJson.has("name") ? pageJson.get("name").asText() : "Page Facebook " + pageId;
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "message", "✅ Jeton et ID de Page validés avec succès ! Page : " + returnedName,
                        "pageId", pageId,
                        "pageName", returnedName));
            } else {
                // Le jeton est bon, mais l'ID de Page spécifié est faux ou inaccessible !
                String pageErrorDetail = parseMetaError(pageResp.body());
                return ResponseEntity.ok(Map.of(
                        "success", false,
                        "errorTarget", "pageId",
                        "message", "❌ Problème d'ID de Page : L'ID spécifié (" + pageId + ") est introuvable ou inaccessible avec ce jeton (" + pageErrorDetail + "). Note : votre jeton appartient à la Page \"" + autoPageName + "\" (ID: " + autoPageId + ").",
                        "suggestedPageId", autoPageId,
                        "suggestedPageName", autoPageName));
            }
        } catch (Exception ex) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "message", "Erreur réseau lors de la validation Meta : " + ex.getMessage()));
        }
    }

    /**
     * Determine whether to route to official Meta Graph API or local mock server.
     * Real Meta tokens begin with EA... or are long tokens (> 50 chars).
     */
    private String resolveMetaBaseUrl(String token) {
        if (token != null && (token.startsWith("EA") || token.length() > 50) && !token.startsWith("pagepilot-demo")) {
            return "https://graph.facebook.com";
        }
        return metaProperties.graphBaseUrl();
    }

    /**
     * Extracts clear, human-readable error messages from Meta Graph API error payload.
     */
    private String parseMetaError(String body) {
        if (body == null || body.isBlank()) return "Réponse vide de Meta";
        try {
            JsonNode tree = json.readTree(body);
            if (tree.has("error")) {
                JsonNode err = tree.get("error");
                String msg = err.has("message") ? err.get("message").asText() : "";
                int code = err.has("code") ? err.get("code").asInt() : -1;
                int subcode = err.has("error_subcode") ? err.get("error_subcode").asInt() : -1;

                if (code == 190) {
                    if (subcode == 463) return "Session Facebook expirée (code 190, sous-code 463). Veuillez regénérer le jeton dans Graph Explorer.";
                    if (subcode == 467) return "Jeton invalide (code 190, sous-code 467).";
                    return "Jeton invalide ou session expirée (code 190) : " + msg;
                }
                if (code == 100) {
                    return "ID introuvable ou paramètre incorrect (code 100) : " + msg;
                }
                if (code == 200 || code == 10) {
                    return "Permissions insuffisantes (code " + code + ") : " + msg;
                }
                return msg.isBlank() ? "Erreur Meta code " + code : msg + " (code " + code + ")";
            }
        } catch (Exception ignored) {
        }
        return "Erreur Meta : " + (body.length() > 100 ? body.substring(0, 100) + "..." : body);
    }

    private String maskKey(String key) {
        if (key == null || key.isBlank()) return "";
        if (key.length() <= 8) return "••••••••";
        return key.substring(0, 6) + "••••••••" + key.substring(key.length() - 4);
    }

    private String escapeXml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}

