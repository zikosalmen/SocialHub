package tn.pagepilot.gateway.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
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
        String model = body.getOrDefault("model", "gemini-1.5-flash").strip();

        if (apiKey.isBlank() || apiKey.startsWith("***") || apiKey.contains("...")) {
            var rows = jdbc.queryForList("SELECT ai_api_key, ai_model FROM tenants WHERE id = ?", tenant.tenantId());
            if (!rows.isEmpty() && rows.getFirst().get("ai_api_key") != null) {
                apiKey = (String) rows.getFirst().get("ai_api_key");
                if (model.isBlank() && rows.getFirst().get("ai_model") != null) {
                    model = (String) rows.getFirst().get("ai_model");
                }
            }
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
            String baseUrl = "gemini".equals(provider)
                    ? "https://generativelanguage.googleapis.com/v1beta/openai"
                    : "https://api.openai.com/v1";

            String testPayload = json.writeValueAsString(Map.of(
                    "model", model,
                    "messages", java.util.List.of(Map.of("role", "user", "content", "Réponds par: OK")),
                    "max_tokens", 5));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/chat/completions"))
                    .timeout(Duration.ofSeconds(6))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(testPayload))
                    .build();

            HttpResponse<String> resp = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (resp.statusCode() == 200) {
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "message", "Connexion réussie ! L'API " + ( "gemini".equals(provider) ? "Google Gemini" : "OpenAI" ) + " a répondu correctement.",
                        "provider", provider,
                        "model", model));
            } else {
                return ResponseEntity.ok(Map.of(
                        "success", false,
                        "message", "Échec d'authentification (" + resp.statusCode() + ") : Vérifiez la validité de votre clé API " + provider.toUpperCase()));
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

