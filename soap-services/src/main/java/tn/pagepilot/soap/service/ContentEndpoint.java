package tn.pagepilot.soap.service;

import java.util.List;
import java.util.Locale;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import tn.pagepilot.soap.contract.generated.GeneratePostRequest;
import tn.pagepilot.soap.contract.generated.GeneratePostResponse;

@Endpoint
public class ContentEndpoint {
    private static final String NAMESPACE = "urn:pagepilot:contracts:v1";

    @PayloadRoot(namespace = NAMESPACE, localPart = "generatePostRequest")
    @ResponsePayload
    public GeneratePostResponse generatePost(@RequestPayload GeneratePostRequest request) {
        String objective = request.getObjective().strip();
        if (objective.length() > 280) {
            throw new IllegalArgumentException("L’objectif du post doit faire au plus 280 caractères.");
        }
        boolean english = request.getLanguage().toLowerCase(Locale.ROOT).startsWith("en");
        List<String> bodies = english
                ? List.of("A new idea for " + objective + ". What would you like to know?",
                        "Let's talk about " + objective + ". Share your thoughts with us.")
                : List.of("Une idée à découvrir autour de « " + objective + " ». Qu’en pensez-vous ?",
                        "Parlons de « " + objective + " » : partagez votre avis en commentaire.");

        GeneratePostResponse response = new GeneratePostResponse();
        for (int index = 0; index < bodies.size(); index++) {
            GeneratePostResponse.Variant variant = new GeneratePostResponse.Variant();
            variant.setVariantId("draft-" + (index + 1));
            variant.setBody(bodies.get(index));
            response.getVariant().add(variant);
        }
        return response;
    }
}
