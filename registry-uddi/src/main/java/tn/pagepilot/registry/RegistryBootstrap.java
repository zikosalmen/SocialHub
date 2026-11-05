package tn.pagepilot.registry;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tn.pagepilot.registry.soap.generated.ServiceRecord;

@Component
public class RegistryBootstrap implements ApplicationRunner {
    private final ServiceDirectory directory;
    private final Environment environment;
    private final String publicBaseUrl;

    public RegistryBootstrap(
            ServiceDirectory directory,
            Environment environment,
            @Value("${pagepilot.registry.public-base-url:http://localhost}") String publicBaseUrl) {
        this.directory = directory;
        this.environment = environment;
        this.publicBaseUrl = publicBaseUrl.replaceAll("/$", "");
    }

    @Override
    public void run(ApplicationArguments args) {
        String port = environment.getProperty(
                "local.server.port", environment.getProperty("server.port", "8082"));
        ServiceRecord registry = new ServiceRecord();
        registry.setServiceKey("pagepilot-registry-v1");
        registry.setServiceName("PagePilot Registry");
        registry.setOrganizationKey("pagepilot");
        registry.setWsdlUrl(publicBaseUrl + ":" + port + "/soap/registry.wsdl");
        registry.setEndpointUrl(publicBaseUrl + ":" + port + "/soap/registry");
        registry.setBindingName("RegistryBinding");
        if (!directory.publish(registry)) {
            throw new IllegalStateException("Could not publish the registry service in its own directory");
        }
    }
}
