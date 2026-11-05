package tn.pagepilot.soap.service;

import java.math.BigDecimal;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.soap.contract.generated.ProcessMessageRequest;
import tn.pagepilot.soap.contract.generated.ProcessMessageResponse;

@Endpoint
public class ConversationEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";

    @PayloadRoot(namespace = NAMESPACE, localPart = "processMessageRequest")
    @ResponsePayload
    public ProcessMessageResponse processMessage(@RequestPayload ProcessMessageRequest request) {
        // Message classification and AI replies are implemented in a later phase.
        ProcessMessageResponse response = new ProcessMessageResponse();
        response.setAction("draft");
        response.setReplyText("Brouillon à vérifier avant tout envoi.");
        response.setConfidence(BigDecimal.ZERO);
        return response;
    }
}
