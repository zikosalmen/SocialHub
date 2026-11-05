package tn.pagepilot.soap.service;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import java.util.Locale;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.soap.contract.generated.SearchProductsRequest;
import tn.pagepilot.soap.contract.generated.SearchProductsResponse;

@Endpoint
public class KnowledgeEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";
    private static final List<Product> DEMO_CATALOGUE = List.of(
            new Product("cafe-01", "Café des collines", "boissons", new BigDecimal("12.50"), "EUR", 24),
            new Product("the-02", "Thé vert nature", "boissons", new BigDecimal("8.00"), "EUR", 0),
            new Product("mug-03", "Mug artisanal", "accessoires", new BigDecimal("18.00"), "EUR", 7));

    @PayloadRoot(namespace = NAMESPACE, localPart = "searchProductsRequest")
    @ResponsePayload
    public SearchProductsResponse searchProducts(@RequestPayload SearchProductsRequest request) {
        SearchProductsResponse response = new SearchProductsResponse();
        String category = request.getCategory() == null ? "" : request.getCategory().strip().toLowerCase(Locale.ROOT);
        DEMO_CATALOGUE.stream()
                .filter(product -> category.isEmpty() || product.category().toLowerCase(Locale.ROOT).contains(category))
                .filter(product -> request.getMaxPrice() == null || product.price().compareTo(request.getMaxPrice()) <= 0)
                .filter(product -> !request.isInStockOnly() || product.stock() > 0)
                .forEach(product -> {
                    SearchProductsResponse.Product item = new SearchProductsResponse.Product();
                    item.setProductId(product.id());
                    item.setName(product.name());
                    item.setCategory(product.category());
                    item.setPrice(product.price());
                    item.setCurrency(product.currency());
                    item.setStock(BigInteger.valueOf(product.stock()));
                    response.getProduct().add(item);
                });
        return response;
    }

    private record Product(String id, String name, String category, BigDecimal price, String currency, int stock) {}
}
