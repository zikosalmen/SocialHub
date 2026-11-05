package tn.pagepilot.soap;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.ws.test.server.MockWebServiceClient;
import org.springframework.xml.transform.StringSource;

import static org.springframework.ws.test.server.RequestCreators.withPayload;
import static org.springframework.ws.test.server.ResponseMatchers.xpath;

@SpringBootTest(properties = "pagepilot.registry.registration-enabled=false")
class SoapServicesIntegrationTest {
    private final ApplicationContext applicationContext;
    private MockWebServiceClient mockClient;

    SoapServicesIntegrationTest(ApplicationContext applicationContext) {
        this.applicationContext = applicationContext;
    }

    @BeforeEach
    void createClient() {
        mockClient = MockWebServiceClient.createClient(applicationContext);
    }

    @Test
    void returnsTheRequestedTenantProfile() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:getProfileRequest xmlns:svc="urn:pagepilot:contracts:v1"><svc:tenantId>tenant-a</svc:tenantId></svc:getProfileRequest>
                """)))
                .andExpect(xpath("//*[local-name()='tenantId']").evaluatesTo("tenant-a"))
                .andExpect(xpath("//*[local-name()='displayName']").evaluatesTo("PagePilot Démo"));
    }

    @Test
    void returnsASimulatedPageConnectionWithoutEchoingTheTokenReference() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:connectPageRequest xmlns:svc="urn:pagepilot:contracts:v1">
                  <svc:tenantId>tenant-a</svc:tenantId><svc:externalPageId>page-a</svc:externalPageId>
                  <svc:pageName>Page démo</svc:pageName><svc:encryptedTokenReference>secret-reference</svc:encryptedTokenReference>
                </svc:connectPageRequest>
                """)))
                .andExpect(xpath("//*[local-name()='status']").evaluatesTo("simulated"))
                .andExpect(xpath("//*[local-name()='connectionId']").exists())
                .andExpect(xpath("//*[contains(text(),'secret-reference')]").doesNotExist());
    }

    @Test
    void searchesTheDemoCatalogueWithFilters() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:searchProductsRequest xmlns:svc="urn:pagepilot:contracts:v1">
                  <svc:tenantId>tenant-a</svc:tenantId><svc:category>boissons</svc:category>
                  <svc:maxPrice>13.00</svc:maxPrice><svc:inStockOnly>true</svc:inStockOnly>
                </svc:searchProductsRequest>
                """)))
                .andExpect(xpath("count(//*[local-name()='product'])").evaluatesTo("1"))
                .andExpect(xpath("//*[local-name()='productId']").evaluatesTo("cafe-01"));
    }

    @Test
    void keepsIncomingMessagesAsDraftsForHumanReview() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:processMessageRequest xmlns:svc="urn:pagepilot:contracts:v1">
                  <svc:tenantId>tenant-a</svc:tenantId><svc:pageId>page-a</svc:pageId>
                  <svc:externalMessageId>message-a</svc:externalMessageId><svc:senderId>visitor-a</svc:senderId>
                  <svc:eventType>comment</svc:eventType><svc:body>Bonjour</svc:body>
                  <svc:occurredAt>2026-11-05T10:00:00Z</svc:occurredAt>
                </svc:processMessageRequest>
                """)))
                .andExpect(xpath("//*[local-name()='action']").evaluatesTo("draft"))
                .andExpect(xpath("//*[local-name()='confidence']").evaluatesTo("0"));
    }

    @Test
    void generatesTwoUnapprovedDraftVariants() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:generatePostRequest xmlns:svc="urn:pagepilot:contracts:v1">
                  <svc:tenantId>tenant-a</svc:tenantId><svc:objective>lancement</svc:objective>
                  <svc:language>fr-FR</svc:language>
                </svc:generatePostRequest>
                """)))
                .andExpect(xpath("count(//*[local-name()='variant'])").evaluatesTo("2"))
                .andExpect(xpath("//*[local-name()='variantId']").evaluatesTo("draft-1"));
    }
}
