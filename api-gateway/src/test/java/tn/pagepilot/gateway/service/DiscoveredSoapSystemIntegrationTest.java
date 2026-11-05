package tn.pagepilot.gateway.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import tn.pagepilot.gateway.knowledge.generated.KnowledgePortType;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsRequest;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsResponse;
import tn.pagepilot.gateway.registry.generated.FindServiceRequest;
import tn.pagepilot.gateway.registry.generated.FindServiceResponse;
import tn.pagepilot.gateway.registry.generated.GetServiceDetailRequest;
import tn.pagepilot.gateway.registry.generated.GetServiceDetailResponse;
import tn.pagepilot.gateway.registry.generated.PublishServiceRequest;
import tn.pagepilot.gateway.registry.generated.PublishServiceResponse;
import tn.pagepilot.gateway.registry.generated.RegistryPortType;
import tn.pagepilot.gateway.registry.generated.ServiceRecord;
import tn.pagepilot.registry.RegistryEndpoint;
import tn.pagepilot.registry.ServiceDirectory;
import tn.pagepilot.soap.service.KnowledgeEndpoint;

/** Composes the real service handlers through an in-memory adapter because this Windows JDK cannot start Tomcat's selector loopback pipe. */
class DiscoveredSoapSystemIntegrationTest {
    private static final String REGISTRY_URL = "http://registry:8082/soap/registry";
    private static final String KNOWLEDGE_URL = "http://soap-services:8081/soap/knowledge";

    @Test
    void discoversThePublishedKnowledgeEndpointAndReturnsItsFilteredCatalogue() {
        ServiceDirectory directory = new ServiceDirectory();
        RegistryEndpoint registryEndpoint = new RegistryEndpoint(directory);
        KnowledgeEndpoint knowledgeEndpoint = new KnowledgeEndpoint();

        tn.pagepilot.registry.soap.generated.ServiceRecord published = new tn.pagepilot.registry.soap.generated.ServiceRecord();
        published.setServiceKey("pagepilot-knowledge-v1");
        published.setServiceName("KnowledgeService");
        published.setOrganizationKey("pagepilot");
        published.setWsdlUrl("http://soap-services:8081/soap/knowledge.wsdl");
        published.setEndpointUrl(KNOWLEDGE_URL);
        published.setBindingName("KnowledgeBinding");
        tn.pagepilot.registry.soap.generated.PublishServiceRequest publish =
                new tn.pagepilot.registry.soap.generated.PublishServiceRequest();
        publish.setService(published);
        assertTrue(registryEndpoint.publishService(publish).isPublished());

        String[] usedEndpoints = new String[2];
        SoapClientFactory inMemoryClients = new SoapClientFactory() {
            @Override
            public RegistryPortType registry(String endpointUrl) {
                usedEndpoints[0] = endpointUrl;
                return new RegistryPortType() {
                    @Override
                    public PublishServiceResponse publishService(PublishServiceRequest request) {
                        tn.pagepilot.registry.soap.generated.PublishServiceRequest serverRequest =
                                new tn.pagepilot.registry.soap.generated.PublishServiceRequest();
                        serverRequest.setService(toRegistryRecord(request.getService()));
                        var serverResponse = registryEndpoint.publishService(serverRequest);
                        PublishServiceResponse response = new PublishServiceResponse();
                        response.setServiceKey(serverResponse.getServiceKey());
                        response.setPublished(serverResponse.isPublished());
                        return response;
                    }

                    @Override
                    public FindServiceResponse findService(FindServiceRequest request) {
                        tn.pagepilot.registry.soap.generated.FindServiceRequest serverRequest =
                                new tn.pagepilot.registry.soap.generated.FindServiceRequest();
                        serverRequest.setNameOrCategory(request.getNameOrCategory());
                        var serverResponse = registryEndpoint.findService(serverRequest);
                        FindServiceResponse response = new FindServiceResponse();
                        serverResponse.getService().stream()
                                .map(DiscoveredSoapSystemIntegrationTest::toGatewayRecord)
                                .forEach(response.getService()::add);
                        return response;
                    }

                    @Override
                    public GetServiceDetailResponse getServiceDetail(GetServiceDetailRequest request) {
                        tn.pagepilot.registry.soap.generated.GetServiceDetailRequest serverRequest =
                                new tn.pagepilot.registry.soap.generated.GetServiceDetailRequest();
                        serverRequest.setServiceKey(request.getServiceKey());
                        var serverResponse = registryEndpoint.getServiceDetail(serverRequest);
                        GetServiceDetailResponse response = new GetServiceDetailResponse();
                        if (serverResponse.getService() != null) {
                            response.setService(toGatewayRecord(serverResponse.getService()));
                        }
                        return response;
                    }
                };
            }

            @Override
            public KnowledgePortType knowledge(String endpointUrl) {
                usedEndpoints[1] = endpointUrl;
                return request -> {
                    tn.pagepilot.soap.contract.generated.SearchProductsRequest serverRequest =
                            new tn.pagepilot.soap.contract.generated.SearchProductsRequest();
                    serverRequest.setTenantId(request.getTenantId());
                    serverRequest.setCategory(request.getCategory());
                    serverRequest.setMaxPrice(request.getMaxPrice());
                    serverRequest.setInStockOnly(request.isInStockOnly());
                    var serverResponse = knowledgeEndpoint.searchProducts(serverRequest);
                    SearchProductsResponse response = new SearchProductsResponse();
                    serverResponse.getProduct().forEach(item -> {
                        SearchProductsResponse.Product product = new SearchProductsResponse.Product();
                        product.setProductId(item.getProductId());
                        product.setName(item.getName());
                        product.setCategory(item.getCategory());
                        product.setPrice(item.getPrice());
                        product.setCurrency(item.getCurrency());
                        product.setStock(item.getStock());
                        response.getProduct().add(product);
                    });
                    return response;
                };
            }
        };

        PagePilotDiscoveryClient gateway = new PagePilotDiscoveryClient(
                inMemoryClients, REGISTRY_URL, "http://soap-services:8081");
        SearchProductsResponse result = gateway.searchProducts(
                "tenant-a", "boissons", new BigDecimal("13.00"), true);

        assertEquals(REGISTRY_URL, usedEndpoints[0]);
        assertEquals(KNOWLEDGE_URL, usedEndpoints[1]);
        assertEquals(1, result.getProduct().size());
        assertEquals("cafe-01", result.getProduct().getFirst().getProductId());
    }

    private static tn.pagepilot.registry.soap.generated.ServiceRecord toRegistryRecord(ServiceRecord source) {
        tn.pagepilot.registry.soap.generated.ServiceRecord result =
                new tn.pagepilot.registry.soap.generated.ServiceRecord();
        result.setServiceKey(source.getServiceKey());
        result.setServiceName(source.getServiceName());
        result.setOrganizationKey(source.getOrganizationKey());
        result.setWsdlUrl(source.getWsdlUrl());
        result.setEndpointUrl(source.getEndpointUrl());
        result.setBindingName(source.getBindingName());
        return result;
    }

    private static ServiceRecord toGatewayRecord(
            tn.pagepilot.registry.soap.generated.ServiceRecord source) {
        ServiceRecord result = new ServiceRecord();
        result.setServiceKey(source.getServiceKey());
        result.setServiceName(source.getServiceName());
        result.setOrganizationKey(source.getOrganizationKey());
        result.setWsdlUrl(source.getWsdlUrl());
        result.setEndpointUrl(source.getEndpointUrl());
        result.setBindingName(source.getBindingName());
        return result;
    }
}
