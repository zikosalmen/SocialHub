package tn.pagepilot.soap.service;

import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.soap.contract.generated.GetProfileRequest;
import tn.pagepilot.soap.contract.generated.GetProfileResponse;

@Endpoint
public class ProfileEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";

    @PayloadRoot(namespace = NAMESPACE, localPart = "getProfileRequest")
    @ResponsePayload
    public GetProfileResponse getProfile(@RequestPayload GetProfileRequest request) {
        GetProfileResponse response = new GetProfileResponse();
        response.setTenantId(request.getTenantId());
        response.setDisplayName("PagePilot Démo");
        response.setDefaultLanguage("fr-FR");
        response.setBrandVoice("Chaleureux, précis et transparent.");
        return response;
    }
}
