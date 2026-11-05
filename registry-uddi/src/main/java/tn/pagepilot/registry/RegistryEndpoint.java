package tn.pagepilot.registry;

import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.registry.soap.generated.FindServiceRequest;
import tn.pagepilot.registry.soap.generated.FindServiceResponse;
import tn.pagepilot.registry.soap.generated.GetServiceDetailRequest;
import tn.pagepilot.registry.soap.generated.GetServiceDetailResponse;
import tn.pagepilot.registry.soap.generated.PublishServiceRequest;
import tn.pagepilot.registry.soap.generated.PublishServiceResponse;

@Endpoint
public class RegistryEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";
    private final ServiceDirectory directory;

    public RegistryEndpoint(ServiceDirectory directory) {
        this.directory = directory;
    }

    @PayloadRoot(namespace = NAMESPACE, localPart = "publishServiceRequest")
    @ResponsePayload
    public PublishServiceResponse publishService(@RequestPayload PublishServiceRequest request) {
        if (request.getService() == null) {
            throw new IllegalArgumentException("A service record is required");
        }
        PublishServiceResponse response = new PublishServiceResponse();
        String serviceKey = request.getService().getServiceKey();
        boolean published = directory.publish(request.getService());
        response.setServiceKey(serviceKey == null ? "" : serviceKey);
        response.setPublished(published);
        return response;
    }

    @PayloadRoot(namespace = NAMESPACE, localPart = "findServiceRequest")
    @ResponsePayload
    public FindServiceResponse findService(@RequestPayload FindServiceRequest request) {
        FindServiceResponse response = new FindServiceResponse();
        response.getService().addAll(directory.find(request.getNameOrCategory()));
        return response;
    }

    @PayloadRoot(namespace = NAMESPACE, localPart = "getServiceDetailRequest")
    @ResponsePayload
    public GetServiceDetailResponse getServiceDetail(@RequestPayload GetServiceDetailRequest request) {
        GetServiceDetailResponse response = new GetServiceDetailResponse();
        response.setService(directory.get(request.getServiceKey()));
        return response;
    }
}
