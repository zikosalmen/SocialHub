package tn.pagepilot.gateway.service;

import java.math.BigDecimal;
import java.net.URI;
import java.util.Arrays;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tn.pagepilot.gateway.knowledge.generated.KnowledgePortType;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsRequest;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsResponse;
import tn.pagepilot.gateway.registry.generated.FindServiceRequest;
import tn.pagepilot.gateway.registry.generated.FindServiceResponse;
import tn.pagepilot.gateway.registry.generated.GetServiceDetailRequest;
import tn.pagepilot.gateway.registry.generated.GetServiceDetailResponse;
import tn.pagepilot.gateway.registry.generated.RegistryPortType;
import tn.pagepilot.gateway.registry.generated.ServiceRecord;

/** Resolves a service through the registry before invoking its SOAP endpoint. */
@Service
public class PagePilotDiscoveryClient {
    private final SoapClientFactory clients;
    private final String registryEndpoint;
    private final Set<String> allowedOrigins;

    public PagePilotDiscoveryClient(
            SoapClientFactory clients,
            @Value("${pagepilot.registry.endpoint:http://localhost:8082/soap/registry}") String registryEndpoint,
            @Value("${pagepilot.discovery.allowed-origins:http://localhost:8081}") String allowedOrigins) {
        this.clients = clients;
        this.registryEndpoint = registryEndpoint;
        this.allowedOrigins = Arrays.stream(allowedOrigins.split(","))
                .map(String::strip)
                .filter(origin -> !origin.isEmpty())
                .map(PagePilotDiscoveryClient::normalizeAllowedOrigin)
                .collect(Collectors.toUnmodifiableSet());
    }

    public SearchProductsResponse searchProducts(
            String tenantId, String category, BigDecimal maxPrice, boolean inStockOnly) {
        String knowledgeEndpoint = discoverKnowledgeEndpoint();
        KnowledgePortType knowledge = clients.knowledge(knowledgeEndpoint);
        SearchProductsRequest request = new SearchProductsRequest();
        request.setTenantId(tenantId);
        request.setCategory(category);
        request.setMaxPrice(maxPrice);
        request.setInStockOnly(inStockOnly);
        return knowledge.searchProducts(request);
    }

    String discoverKnowledgeEndpoint() {
        RegistryPortType registry = clients.registry(registryEndpoint);
        FindServiceRequest find = new FindServiceRequest();
        find.setNameOrCategory("KnowledgeService");
        FindServiceResponse matches = registry.findService(find);
        if (matches.getService().isEmpty()) {
            throw new IllegalStateException("KnowledgeService is not published in the service registry");
        }

        GetServiceDetailRequest detailRequest = new GetServiceDetailRequest();
        detailRequest.setServiceKey(matches.getService().getFirst().getServiceKey());
        GetServiceDetailResponse detail = registry.getServiceDetail(detailRequest);
        ServiceRecord service = detail.getService();
        if (service == null || service.getEndpointUrl() == null) {
            throw new IllegalStateException("The registry returned no KnowledgeService endpoint");
        }
        return validateKnowledgeEndpoint(service.getEndpointUrl());
    }

    private String validateKnowledgeEndpoint(String endpoint) {
        URI uri;
        try {
            uri = URI.create(endpoint).normalize();
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("The registry returned an invalid KnowledgeService endpoint", exception);
        }
        if (!Objects.equals(uri.getPath(), "/soap/knowledge")
                || uri.getUserInfo() != null
                || uri.getQuery() != null
                || uri.getFragment() != null
                || !allowedOrigins.contains(canonicalOrigin(uri))) {
            throw new IllegalStateException(
                    "The registry returned a KnowledgeService endpoint outside the origin allowlist");
        }
        return uri.toString();
    }

    private static String normalizeAllowedOrigin(String value) {
        URI uri;
        try {
            uri = URI.create(value);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Invalid configured discovery origin", exception);
        }
        if ((uri.getPath() != null && !uri.getPath().isEmpty() && !uri.getPath().equals("/"))
                || uri.getQuery() != null
                || uri.getFragment() != null) {
            throw new IllegalArgumentException("Discovery allowlist entries must be origins without a path");
        }
        String origin = canonicalOrigin(uri);
        if (origin.isEmpty()) {
            throw new IllegalArgumentException("Discovery allowlist entries must use HTTP(S) and a host");
        }
        return origin;
    }

    private static String canonicalOrigin(URI uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        if ((!scheme.equals("http") && !scheme.equals("https"))
                || host.isEmpty()
                || uri.getUserInfo() != null) {
            return "";
        }
        int port = uri.getPort();
        if (port < 0) {
            port = scheme.equals("https") ? 443 : 80;
        }
        return scheme + "://" + host + ":" + port;
    }
}
