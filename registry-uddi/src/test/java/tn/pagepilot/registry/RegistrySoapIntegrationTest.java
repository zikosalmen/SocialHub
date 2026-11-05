package tn.pagepilot.registry;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.ws.test.server.MockWebServiceClient;
import org.springframework.xml.transform.StringSource;

import static org.springframework.ws.test.server.RequestCreators.withPayload;
import static org.springframework.ws.test.server.ResponseMatchers.xpath;

@SpringBootTest
class RegistrySoapIntegrationTest {
    private final ApplicationContext applicationContext;
    private MockWebServiceClient mockClient;

    RegistrySoapIntegrationTest(ApplicationContext applicationContext) {
        this.applicationContext = applicationContext;
    }

    @BeforeEach
    void createClient() {
        mockClient = MockWebServiceClient.createClient(applicationContext);
    }

    @Test
    void publishesAndDiscoversAServiceThroughSoapPayloads() {
        String namespace = "urn:pagepilot:contracts:v1";
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:publishServiceRequest xmlns:svc="%s">
                  <svc:service>
                    <svc:serviceKey>integration-knowledge</svc:serviceKey>
                    <svc:serviceName>KnowledgeService</svc:serviceName>
                    <svc:organizationKey>pagepilot</svc:organizationKey>
                    <svc:wsdlUrl>http://localhost:8081/soap/knowledge.wsdl</svc:wsdlUrl>
                    <svc:endpointUrl>http://localhost:8081/soap/knowledge</svc:endpointUrl>
                    <svc:bindingName>KnowledgeBinding</svc:bindingName>
                  </svc:service>
                </svc:publishServiceRequest>
                """.formatted(namespace))))
                .andExpect(xpath("//*[local-name()='published']").evaluatesTo("true"));

        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:findServiceRequest xmlns:svc="%s">
                  <svc:nameOrCategory>knowledge</svc:nameOrCategory>
                </svc:findServiceRequest>
                """.formatted(namespace))))
                .andExpect(xpath("//*[local-name()='serviceKey']").evaluatesTo("integration-knowledge"))
                .andExpect(xpath("//*[local-name()='endpointUrl']")
                        .evaluatesTo("http://localhost:8081/soap/knowledge"));
    }

    @Test
    void returnsAnEmptyDetailForAnUnknownKey() {
        mockClient.sendRequest(withPayload(new StringSource("""
                <svc:getServiceDetailRequest xmlns:svc="urn:pagepilot:contracts:v1">
                  <svc:serviceKey>missing-service</svc:serviceKey>
                </svc:getServiceDetailRequest>
                """)))
                .andExpect(xpath("//*[local-name()='service']").doesNotExist());
    }
}
