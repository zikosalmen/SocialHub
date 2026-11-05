package tn.pagepilot.soap.service;

import java.util.UUID;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.soap.contract.generated.ConnectPageRequest;
import tn.pagepilot.soap.contract.generated.ConnectPageResponse;

@Endpoint
public class PageConnectionEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";

    @PayloadRoot(namespace = NAMESPACE, localPart = "connectPageRequest")
    @ResponsePayload
    public ConnectPageResponse connectPage(@RequestPayload ConnectPageRequest request) {
        // The connector is a demo stub. It deliberately ignores the token reference
        // and does not claim that a Meta authorization or API call took place.
        ConnectPageResponse response = new ConnectPageResponse();
        response.setConnectionId("demo-" + UUID.randomUUID());
        response.setStatus("simulated");
        return response;
    }
}
