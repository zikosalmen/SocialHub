package tn.pagepilot.soap.registration;

import jakarta.xml.ws.BindingProvider;
import java.net.URL;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tn.pagepilot.soap.contract.generated.PublishServiceRequest;
import tn.pagepilot.soap.contract.generated.RegistryPortType;
import tn.pagepilot.soap.contract.generated.RegistryService;
import tn.pagepilot.soap.contract.generated.ServiceRecord;

@Component
@ConditionalOnProperty(name = "pagepilot.registry.registration-enabled", havingValue = "true", matchIfMissing = true)
public class ServiceRegistrationRunner implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(ServiceRegistrationRunner.class);
    private final String registryEndpoint;
    private final String serviceBaseUrl;

    public ServiceRegistrationRunner(
            @Value("${pagepilot.registry.endpoint:http://localhost:8082/soap/registry}") String registryEndpoint,
            @Value("${pagepilot.services.public-base-url:http://localhost:8081}") String serviceBaseUrl) {
        this.registryEndpoint = registryEndpoint;
        this.serviceBaseUrl = serviceBaseUrl.replaceAll("/$", "");
    }

    @Override
    public void run(ApplicationArguments args) {
        URL wsdl = RegistryService.class.getResource("/wsdl/registry.wsdl");
        if (wsdl == null) {
            throw new IllegalStateException("Registry WSDL is missing from the contracts artifact");
        }
        RegistryPortType registry = new RegistryService(wsdl).getRegistryPort();
        ((BindingProvider) registry).getRequestContext().put(
                BindingProvider.ENDPOINT_ADDRESS_PROPERTY, registryEndpoint);

        List<ServiceRecord> records = List.of(
                record("profile", "ProfileService", "ProfileBinding"),
                record("page-connection", "PageConnectionService", "PageConnectionBinding"),
                record("knowledge", "KnowledgeService", "KnowledgeBinding"),
                record("conversation", "ConversationService", "ConversationBinding"),
                record("content", "ContentService", "ContentBinding"));
        for (ServiceRecord service : records) {
            publishWithRetry(registry, service);
        }
    }

    private void publishWithRetry(RegistryPortType registry, ServiceRecord service) {
        for (int attempt = 1; attempt <= 5; attempt++) {
            try {
                PublishServiceRequest request = new PublishServiceRequest();
                request.setService(service);
                if (registry.publishService(request).isPublished()) {
                    LOGGER.info("Registered {} at {}", service.getServiceName(), service.getEndpointUrl());
                    return;
                }
                LOGGER.warn("The registry rejected publication for {}", service.getServiceKey());
                return;
            } catch (RuntimeException exception) {
                if (attempt == 5) {
                    LOGGER.warn("Could not register {} after {} attempts: {}",
                            service.getServiceName(), attempt, exception.getClass().getSimpleName());
                    return;
                }
                try {
                    Thread.sleep(attempt * 500L);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    LOGGER.warn("Registration interrupted for {}", service.getServiceName());
                    return;
                }
            }
        }
    }

    private ServiceRecord record(String path, String name, String binding) {
        ServiceRecord service = new ServiceRecord();
        service.setServiceKey("pagepilot-" + path + "-v1");
        service.setServiceName(name);
        service.setOrganizationKey("pagepilot");
        service.setWsdlUrl(serviceBaseUrl + "/soap/" + path + ".wsdl");
        service.setEndpointUrl(serviceBaseUrl + "/soap/" + path);
        service.setBindingName(binding);
        return service;
    }
}
