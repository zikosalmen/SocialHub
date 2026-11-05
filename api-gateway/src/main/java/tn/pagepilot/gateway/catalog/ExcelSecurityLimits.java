package tn.pagepilot.gateway.catalog;

import jakarta.annotation.PostConstruct;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.springframework.context.annotation.Configuration;

/** Applies conservative ZIP/XML limits before Apache POI opens user-provided workbooks. */
@Configuration
public class ExcelSecurityLimits {
    @PostConstruct
    void configure() {
        configureLimits();
    }

    public static void configureLimits() {
        ZipSecureFile.setMinInflateRatio(0.01d);
        ZipSecureFile.setMaxFileCount(200);
        ZipSecureFile.setMaxEntrySize(16L * 1024 * 1024);
        ZipSecureFile.setMaxTextSize(1_000_000L);
    }
}
