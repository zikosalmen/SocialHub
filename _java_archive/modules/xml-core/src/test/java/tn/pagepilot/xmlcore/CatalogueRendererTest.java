package tn.pagepilot.xmlcore;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import org.junit.jupiter.api.Test;

class CatalogueRendererTest {
    @Test
    void generatesBothTextAndHtmlPreviewViews() throws Exception {
        try (InputStream xml = CatalogueRendererTest.class.getResourceAsStream("/examples/catalogue-valid.xml")) {
            String rendered = new CatalogueRenderer().render(xml);
            assertTrue(rendered.contains("<plainText>"));
            assertTrue(rendered.contains("<htmlPreview>"));
            assertTrue(rendered.contains("Pain complet"));
        }
    }
}
