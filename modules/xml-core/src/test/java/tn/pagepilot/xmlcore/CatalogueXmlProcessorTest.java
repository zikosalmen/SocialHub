package tn.pagepilot.xmlcore;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.xml.sax.SAXException;

class CatalogueXmlProcessorTest {
    private final CatalogueXmlProcessor processor = new CatalogueXmlProcessor();

    @Test
    void validatesCatalogueAgainstXsd() throws Exception {
        try (InputStream xml = resource("/examples/catalogue-valid.xml")) {
            processor.validateCatalogue(xml);
        }
        try (InputStream xml = resource("/examples/catalogue-invalid.xml")) {
            assertThrows(SAXException.class, () -> processor.validateCatalogue(xml));
        }
    }

    @Test
    void filtersWithXPathVariablesAndCannotInjectXPath() throws Exception {
        List<ProductMatch> matches;
        try (InputStream xml = resource("/examples/catalogue-valid.xml")) {
            matches = processor.findProducts(xml, "boulangerie", new BigDecimal("10.00"), true);
        }
        assertEquals(1, matches.size());
        assertEquals("BREAD-001", matches.getFirst().id());

        try (InputStream xml = resource("/examples/catalogue-valid.xml")) {
            matches = processor.findProducts(xml, "' or true() or '", null, false);
        }
        assertTrue(matches.isEmpty());
    }

    @Test
    void findsProductsByKeywordsWithSafeXPath() throws Exception {
        List<ProductMatch> matches;
        try (InputStream xml = resource("/examples/catalogue-valid.xml")) {
            matches = processor.findProductsByKeywords(xml, List.of("pain", "dattes"), 5);
        }
        assertEquals(2, matches.size());

        try (InputStream xml = resource("/examples/catalogue-valid.xml")) {
            matches = processor.findProductsByKeywords(xml, List.of("introuvable"), 5);
        }
        assertTrue(matches.isEmpty());
    }

    @Test
    void rejectsDoctypeAndExternalEntities() {
        String xxe = """
                <?xml version="1.0"?>
                <!DOCTYPE catalogue [<!ENTITY leak SYSTEM "file:///C:/Windows/win.ini">]>
                <catalogue xmlns="urn:pagepilot:catalogue:v1"><product id="x" currency="TND">
                <name>&leak;</name><category>x</category><price>1.00</price><stock>1</stock>
                </product></catalogue>
                """;
        assertThrows(SAXException.class, () -> processor.validateCatalogue(input(xxe)));
    }

    @Test
    void capsXmlInputSize() {
        byte[] tooLarge = new byte[XmlSecurity.MAX_XML_BYTES + 1];
        assertThrows(IOException.class, () -> processor.validateCatalogue(new ByteArrayInputStream(tooLarge)));
    }

    @Test
    void capsElementNestingDepth() {
        String deeplyNested = "<root>".repeat(65) + "</root>".repeat(65);
        assertThrows(SAXException.class,
                () -> XmlSecurity.parseDocument(deeplyNested.getBytes(StandardCharsets.UTF_8)));
    }

    private static InputStream resource(String path) {
        InputStream stream = CatalogueXmlProcessorTest.class.getResourceAsStream(path);
        if (stream == null) throw new IllegalStateException("Missing test resource: " + path);
        return stream;
    }

    private static InputStream input(String xml) {
        return new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8));
    }
}
