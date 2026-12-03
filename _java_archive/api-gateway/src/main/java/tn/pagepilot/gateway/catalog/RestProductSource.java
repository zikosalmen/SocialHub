package tn.pagepilot.gateway.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.JsonPointer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.CloseableHttpResponse;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.client5.http.DnsResolver;
import org.apache.hc.core5.http.HttpEntity;
import org.apache.hc.core5.util.Timeout;
import org.apache.hc.client5.http.classic.methods.HttpGet;
import org.springframework.stereotype.Component;

/** HTTPS JSON adapter with DNS pinning, redirect denial, bounded time and response size. */
@Component
public final class RestProductSource implements ProductSource {
    private static final int MAX_RESPONSE_BYTES = 1_000_000;
    private static final int MAX_PRODUCTS = 10_000;
    private static final Pattern HOST = Pattern.compile("(?i)(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*\\.?");
    private static final Pattern BEARER = Pattern.compile("[A-Za-z0-9._~+/-]+=*");
    private static final List<String> FIELDS = List.of(
            "id", "name", "category", "price", "currency", "stock", "discountedPrice", "description", "url");
    private static final Set<String> REQUIRED = Set.of("id", "name", "category", "price", "currency", "stock");
    private static final ThreadPoolExecutor DNS_LOOKUPS = new ThreadPoolExecutor(
            2, 2, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(16), task -> {
                Thread thread = new Thread(task, "pagepilot-catalog-dns");
                thread.setDaemon(true);
                return thread;
            }, new ThreadPoolExecutor.AbortPolicy());
    private final ObjectMapper json;

    public RestProductSource(ObjectMapper json) {
        this.json = json;
    }

    @Override
    public SourceType type() {
        return SourceType.REST;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        CatalogDtos.RestImportRequest request = context.restRequest();
        if (request == null) {
            throw new CatalogImportException("REST_CONFIG_REQUIRED", "REST source settings are required");
        }
        URI uri = validateUri(request.url());
        Map<String, String> fields = validateFields(request.fields());
        JsonPointer itemsPointer;
        try {
            if (request.itemsPointer() == null || !request.itemsPointer().startsWith("/")) {
                throw new IllegalArgumentException("pointer must start with slash");
            }
            itemsPointer = JsonPointer.compile(request.itemsPointer());
        } catch (IllegalArgumentException invalid) {
            throw new CatalogImportException("REST_MAPPING_INVALID", "The JSON items pointer is invalid");
        }
        String token = request.bearerToken();
        if (token != null && !token.isBlank()
                && (token.length() > 4096 || !BEARER.matcher(token).matches())) {
            throw new CatalogImportException("REST_AUTH_INVALID", "The bearer token has an invalid format");
        }

        try {
            InetAddress[] pinned = resolvePublic(uri.getHost());
            byte[] body = fetch(uri, pinned, token);
            JsonNode root = json.readTree(body);
            JsonNode items = root == null ? null : root.at(itemsPointer);
            if (items == null || !items.isArray()) {
                throw new CatalogImportException("REST_ITEMS_INVALID", "The mapped JSON value must be an array");
            }
            if (items.size() > MAX_PRODUCTS) {
                throw new CatalogImportException("TOO_MANY_ROWS", "The API may return at most 10,000 products");
            }
            List<ProductRecord> products = new ArrayList<>(items.size());
            Set<String> ids = new HashSet<>();
            for (JsonNode item : items) {
                ProductRecord product = ProductRecordValidator.validate(mapProduct(item, fields));
                if (!ids.add(product.id())) {
                    throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "A product id occurs more than once");
                }
                products.add(product);
            }
            return List.copyOf(products);
        } catch (CatalogImportException known) {
            throw known;
        } catch (IOException | InterruptedException | RuntimeException remoteFailure) {
            if (remoteFailure instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new CatalogImportException("REST_FETCH_FAILED", "The product API could not be read safely");
        }
    }

    static URI validateUri(String value) {
        try {
            URI uri = URI.create(value);
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null || !HOST.matcher(host).matches()
                    || uri.getUserInfo() != null || uri.getFragment() != null
                    || (uri.getPort() != -1 && uri.getPort() != 443) || uri.toString().length() > 2048) {
                throw new IllegalArgumentException("disallowed URL");
            }
            return uri;
        } catch (RuntimeException invalid) {
            throw new CatalogImportException("REST_URL_REJECTED", "Use an HTTPS API URL on the standard port without credentials or fragments");
        }
    }

    static InetAddress[] resolvePublic(String hostname) throws UnknownHostException {
        Future<InetAddress[]> lookup;
        try {
            lookup = DNS_LOOKUPS.submit(() -> {
                InetAddress[] resolved = InetAddress.getAllByName(hostname);
                if (resolved.length == 0 || java.util.Arrays.stream(resolved).anyMatch(address -> !isPublicUnicast(address))) {
                    throw new CatalogImportException("REST_ADDRESS_REJECTED", "The API host resolves to a non-public address");
                }
                return resolved;
            });
        } catch (java.util.concurrent.RejectedExecutionException saturated) {
            throw new UnknownHostException("DNS lookup capacity is exhausted");
        }
        try {
            return lookup.get(2, TimeUnit.SECONDS);
        } catch (TimeoutException timedOut) {
            lookup.cancel(true);
            throw new UnknownHostException("DNS lookup exceeded the two-second deadline");
        } catch (InterruptedException interrupted) {
            lookup.cancel(true);
            Thread.currentThread().interrupt();
            throw new UnknownHostException("DNS lookup was interrupted");
        } catch (ExecutionException lookupFailure) {
            if (lookupFailure.getCause() instanceof CatalogImportException catalogFailure) {
                throw catalogFailure;
            }
            if (lookupFailure.getCause() instanceof UnknownHostException unknownHost) {
                throw unknownHost;
            }
            UnknownHostException unknownHost = new UnknownHostException("DNS lookup failed");
            unknownHost.initCause(lookupFailure.getCause());
            throw unknownHost;
        }
    }

    static boolean isPublicUnicast(InetAddress address) {
        if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                || address.isSiteLocalAddress() || address.isMulticastAddress()) {
            return false;
        }
        byte[] bytes = address.getAddress();
        if (address instanceof Inet4Address) {
            int a = bytes[0] & 0xff;
            int b = bytes[1] & 0xff;
            int c = bytes[2] & 0xff;
            return a != 0 && a < 224
                    && !(a == 100 && b >= 64 && b <= 127)
                    && !(a == 192 && (b == 0 || (b == 0 && c == 2) || (b == 88 && c == 99)))
                    && !(a == 198 && (b == 18 || b == 19 || b == 51 && c == 100))
                    && !(a == 203 && b == 0 && c == 113);
        }
        if (address instanceof Inet6Address) {
            // Allow only global-unicast 2000::/3; this excludes ULA, mapped, transition,
            // link-local and other special-use address space by construction.
            int first = bytes[0] & 0xff;
            if ((first & 0xE0) != 0x20) {
                return false;
            }
            boolean documentation = first == 0x20 && (bytes[1] & 0xff) == 0x01
                    && (bytes[2] & 0xff) == 0x0D && (bytes[3] & 0xff) == 0xB8;
            boolean specialProtocol = first == 0x20 && ((bytes[1] & 0xff) == 0x01 && (bytes[2] & 0xff) < 2
                    || (bytes[1] & 0xff) == 0x02);
            return !documentation && !specialProtocol;
        }
        return false;
    }

    private byte[] fetch(URI uri, InetAddress[] pinnedAddresses, String bearerToken)
            throws IOException, InterruptedException {
        DnsResolver pinnedResolver = new DnsResolver() {
            @Override
            public InetAddress[] resolve(String host) throws UnknownHostException {
                verifyHost(host);
                return pinnedAddresses.clone();
            }

            @Override
            public String resolveCanonicalHostname(String host) throws UnknownHostException {
                verifyHost(host);
                return uri.getHost();
            }

            private void verifyHost(String host) throws UnknownHostException {
                if (!host.equalsIgnoreCase(uri.getHost())) {
                    throw new UnknownHostException("Unexpected DNS name");
                }
            }
        };
        var manager = PoolingHttpClientConnectionManagerBuilder.create()
                .setDnsResolver(pinnedResolver)
                .build();
        var requestConfig = RequestConfig.custom()
                .setConnectionRequestTimeout(Timeout.ofSeconds(2))
                .setConnectTimeout(Timeout.ofSeconds(3))
                .setResponseTimeout(Timeout.ofSeconds(8))
                .build();
        HttpGet get = new HttpGet(uri);
        get.setHeader("Accept", "application/json, application/*+json");
        get.setHeader("Accept-Encoding", "identity");
        get.setHeader("User-Agent", "PagePilot-Catalogue-Importer/1.0");
        if (bearerToken != null && !bearerToken.isBlank()) {
            get.setHeader("Authorization", "Bearer " + bearerToken);
        }
        try (CloseableHttpClient client = HttpClients.custom()
                     .setConnectionManager(manager)
                     .setDefaultRequestConfig(requestConfig)
                     .disableRedirectHandling()
                     .disableAutomaticRetries()
                     .build();
             CloseableHttpResponse response = client.execute(get)) {
            if (response.getCode() != 200) {
                throw new CatalogImportException("REST_STATUS_INVALID", "The API returned an unsuccessful status");
            }
            HttpEntity entity = response.getEntity();
            if (entity == null || entity.getContentType() == null
                    || !isJsonContentType(entity.getContentType())) {
                throw new CatalogImportException("REST_CONTENT_TYPE_INVALID", "The API must return JSON");
            }
            if (entity.getContentLength() > MAX_RESPONSE_BYTES) {
                throw new CatalogImportException("REST_RESPONSE_TOO_LARGE", "The API response exceeds 1 MB");
            }
            try (var input = entity.getContent(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int total = 0;
                int read;
                while ((read = input.read(buffer)) != -1) {
                    total += read;
                    if (total > MAX_RESPONSE_BYTES) {
                        throw new CatalogImportException("REST_RESPONSE_TOO_LARGE", "The API response exceeds 1 MB");
                    }
                    output.write(buffer, 0, read);
                }
                return output.toByteArray();
            }
        }
    }

    private static boolean isJsonContentType(String contentType) {
        String normalized = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return normalized.equals("application/json") || normalized.endsWith("+json");
    }

    private static Map<String, String> validateFields(Map<String, String> requested) {
        if (requested == null || requested.size() < 6 || requested.size() > 9
                || !FIELDS.containsAll(requested.keySet()) || !requested.keySet().containsAll(REQUIRED)) {
            throw new CatalogImportException("REST_MAPPING_INVALID", "Map each required product field to a JSON Pointer");
        }
        try {
            for (String pointer : requested.values()) {
                if (pointer == null || !pointer.startsWith("/")) {
                    throw new IllegalArgumentException();
                }
                JsonPointer.compile(pointer);
            }
            return Map.copyOf(requested);
        } catch (RuntimeException invalid) {
            throw new CatalogImportException("REST_MAPPING_INVALID", "A product field mapping is not a valid JSON Pointer");
        }
    }

    private static ProductRecord mapProduct(JsonNode item, Map<String, String> fields) {
        if (item == null || !item.isObject()) {
            throw new CatalogImportException("REST_ITEM_INVALID", "Each product API item must be a JSON object");
        }
        Map<String, String> values = new java.util.HashMap<>();
        for (var entry : fields.entrySet()) {
            JsonNode node = item.at(entry.getValue());
            if (node == null || node.isMissingNode() || node.isNull()) {
                values.put(entry.getKey(), null);
            } else if (node.isValueNode()) {
                values.put(entry.getKey(), node.asText());
            } else {
                throw new CatalogImportException("REST_ITEM_INVALID", "A mapped product field must be a scalar value");
            }
        }
        try {
            BigDecimal price = new BigDecimal(required(values, "price"));
            String discountValue = values.get("discountedPrice");
            BigDecimal discount = discountValue == null || discountValue.isBlank() ? null : new BigDecimal(discountValue);
            int stock = Integer.parseInt(required(values, "stock"));
            return new ProductRecord(required(values, "id"), required(values, "name"),
                    required(values, "category"), values.get("description"), price, discount,
                    required(values, "currency"), stock, values.get("url"));
        } catch (NumberFormatException invalidNumber) {
            throw new CatalogImportException("REST_ITEM_INVALID", "A mapped product price or stock value is invalid");
        }
    }

    private static String required(Map<String, String> values, String name) {
        String value = values.get(name);
        if (value == null || value.isBlank()) {
            throw new CatalogImportException("REST_ITEM_INVALID", "A required product field is missing");
        }
        return value;
    }
}
