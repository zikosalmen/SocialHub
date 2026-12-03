package tn.pagepilot.gateway.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class TimeConfiguration {
    @Bean
    Clock pagePilotClock() {
        return Clock.systemUTC();
    }
}
