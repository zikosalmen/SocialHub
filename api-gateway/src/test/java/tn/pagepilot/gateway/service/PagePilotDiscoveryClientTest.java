package tn.pagepilot.gateway.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import tn.pagepilot.gateway.knowledge.generated.KnowledgePortType;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsRequest;
import tn.pagepilot.gateway.knowledge.generated.SearchProductsResponse;
import tn.pagepilot.gateway.registry.generated.FindServiceResponse;
import tn.pagepilot.gateway.registry.generated.GetServiceDetailResponse;
import tn.pagepilot.gateway.registry.generated.RegistryPortType;
import tn.pagepilot.gateway.registry.generated.ServiceRecord;

class PagePilotDiscoveryClientTest {
    private static final String REGISTRY_URL = "http://registry:8082/soap/registry";
    private static final String KNOWLEDGE_URL = "http://soap-services:8081/soap/knowledge";

    @Test
    void discoversKnowledgeThenQueriesItsPublishedEndpoint() {
        SoapClientFactory clients = mock(SoapClientFactory.class);
        RegistryPortType registry = mock(RegistryPortType.class);
        KnowledgePortType knowledge = mock(KnowledgePortType.class);
        when(clients.registry(REGISTRY_URL)).thenReturn(registry);
        when(clients.knowledge(KNOWLEDGE_URL)).thenReturn(knowledge);

        FindServiceResponse matches = new FindServiceResponse();
        ServiceRecord match = new ServiceRecord();
        match.setServiceKey("pagepilot-knowledge-v1");
        matches.getService().add(match);
        when(registry.findService(any())).thenReturn(matches);

        GetServiceDetailResponse detail = new GetServiceDetailResponse();
        ServiceRecord discovered = new ServiceRecord();
        discovered.setEndpointUrl(KNOWLEDGE_URL);
        detail.setService(discovered);
        when(registry.getServiceDetail(any())).thenReturn(detail);

        SearchProductsResponse expected = new SearchProductsResponse();
        when(knowledge.searchProducts(any(SearchProductsRequest.class))).thenReturn(expected);
        PagePilotDiscoveryClient client = new PagePilotDiscoveryClient(
                clients, REGISTRY_URL, "http://soap-services:8081");

        SearchProductsResponse actual = client.searchProducts("tenant-a", "boissons", new BigDecimal("15.00"), true);

        assertSame(expected, actual);
        verify(clients).knowledge(KNOWLEDGE_URL);
        verify(knowledge).searchProducts(any(SearchProductsRequest.class));
    }

    @Test
    void rejectsRegistryEndpointsOutsideTheConfiguredHostAllowlist() {
        SoapClientFactory clients = mock(SoapClientFactory.class);
        RegistryPortType registry = mock(RegistryPortType.class);
        when(clients.registry(REGISTRY_URL)).thenReturn(registry);

        FindServiceResponse matches = new FindServiceResponse();
        ServiceRecord match = new ServiceRecord();
        match.setServiceKey("pagepilot-knowledge-v1");
        matches.getService().add(match);
        when(registry.findService(any())).thenReturn(matches);

        GetServiceDetailResponse detail = new GetServiceDetailResponse();
        ServiceRecord discovered = new ServiceRecord();
        discovered.setEndpointUrl("http://attacker.example/soap/knowledge");
        detail.setService(discovered);
        when(registry.getServiceDetail(any())).thenReturn(detail);
        PagePilotDiscoveryClient client = new PagePilotDiscoveryClient(
                clients, REGISTRY_URL, "http://soap-services:8081");

        IllegalStateException error = assertThrows(IllegalStateException.class, client::discoverKnowledgeEndpoint);

        assertTrue(error.getMessage().contains("allowlist"));
    }

    @Test
    void rejectsAnUnapprovedPortEvenWhenTheHostIsAllowed() {
        SoapClientFactory clients = mock(SoapClientFactory.class);
        RegistryPortType registry = mock(RegistryPortType.class);
        when(clients.registry(REGISTRY_URL)).thenReturn(registry);
        FindServiceResponse matches = new FindServiceResponse();
        ServiceRecord match = new ServiceRecord();
        match.setServiceKey("pagepilot-knowledge-v1");
        matches.getService().add(match);
        when(registry.findService(any())).thenReturn(matches);
        GetServiceDetailResponse detail = new GetServiceDetailResponse();
        ServiceRecord discovered = new ServiceRecord();
        discovered.setEndpointUrl("http://soap-services:8082/soap/knowledge");
        detail.setService(discovered);
        when(registry.getServiceDetail(any())).thenReturn(detail);
        PagePilotDiscoveryClient client = new PagePilotDiscoveryClient(
                clients, REGISTRY_URL, "http://soap-services:8081");

        IllegalStateException error = assertThrows(IllegalStateException.class, client::discoverKnowledgeEndpoint);

        assertTrue(error.getMessage().contains("allowlist"));
    }

    @Test
    void createsMetroClientsWithTheDynamicallySelectedEndpoint() {
        MetroSoapClientFactory factory = new MetroSoapClientFactory();

        var registry = factory.registry(REGISTRY_URL);
        var knowledge = factory.knowledge(KNOWLEDGE_URL);

        assertEquals(REGISTRY_URL, ((jakarta.xml.ws.BindingProvider) registry).getRequestContext()
                .get(jakarta.xml.ws.BindingProvider.ENDPOINT_ADDRESS_PROPERTY));
        assertEquals(KNOWLEDGE_URL, ((jakarta.xml.ws.BindingProvider) knowledge).getRequestContext()
                .get(jakarta.xml.ws.BindingProvider.ENDPOINT_ADDRESS_PROPERTY));
    }
}
