package tn.pagepilot.gateway.service;

import jakarta.xml.ws.BindingProvider;
import java.net.URL;
import org.springframework.stereotype.Component;
import tn.pagepilot.gateway.knowledge.generated.KnowledgePortType;
import tn.pagepilot.gateway.knowledge.generated.KnowledgeService;
import tn.pagepilot.gateway.registry.generated.RegistryPortType;
import tn.pagepilot.gateway.registry.generated.RegistryService;

@Component
public class MetroSoapClientFactory implements SoapClientFactory {
    @Override
    public RegistryPortType registry(String endpointUrl) {
        URL wsdl = RegistryService.class.getResource("/wsdl/registry.wsdl");
        if (wsdl == null) {
            throw new IllegalStateException("Registry WSDL is missing from the contracts artifact");
        }
        RegistryPortType client = new RegistryService(wsdl).getRegistryPort();
        setEndpoint(client, endpointUrl);
        return client;
    }

    @Override
    public KnowledgePortType knowledge(String endpointUrl) {
        URL wsdl = KnowledgeService.class.getResource("/wsdl/knowledge.wsdl");
        if (wsdl == null) {
            throw new IllegalStateException("Knowledge WSDL is missing from the contracts artifact");
        }
        KnowledgePortType client = new KnowledgeService(wsdl).getKnowledgePort();
        setEndpoint(client, endpointUrl);
        return client;
    }

    private static void setEndpoint(Object client, String endpointUrl) {
        ((BindingProvider) client).getRequestContext().put(
                BindingProvider.ENDPOINT_ADDRESS_PROPERTY, endpointUrl);
    }
}
