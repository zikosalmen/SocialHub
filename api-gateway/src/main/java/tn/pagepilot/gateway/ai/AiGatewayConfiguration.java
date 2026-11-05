package tn.pagepilot.gateway.ai;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tn.pagepilot.ai.AiProviderFactory;
import tn.pagepilot.ai.GroundedAiEngine;

@Configuration
public class AiGatewayConfiguration {

    @Bean
    GroundedAiEngine groundedAiEngine() {
        return new GroundedAiEngine(AiProviderFactory.createFromEnv());
    }
}

