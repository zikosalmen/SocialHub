package tn.pagepilot.xmlcore;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import org.junit.jupiter.api.Test;
import tn.pagepilot.xmlcore.model.ProductCatalogue;

class JaxbCatalogueCodecTest {
    @Test
    void unmarshalsAndMarshalsValidatedCatalogue() throws Exception {
        JaxbCatalogueCodec codec = new JaxbCatalogueCodec();
        ProductCatalogue catalogue;
        try (InputStream xml = JaxbCatalogueCodecTest.class.getResourceAsStream("/examples/catalogue-valid.xml")) {
            catalogue = codec.unmarshal(xml);
        }
        assertEquals(2, catalogue.getProducts().size());
        assertEquals("Pain complet", catalogue.getProducts().getFirst().getName());

        byte[] bytes = codec.marshal(catalogue);
        assertNotNull(bytes);
        ProductCatalogue roundTrip = codec.unmarshal(new ByteArrayInputStream(bytes));
        assertEquals("BREAD-001", roundTrip.getProducts().getFirst().getId());
        assertEquals(catalogue.getProducts().getFirst().getPrice(), roundTrip.getProducts().getFirst().getPrice());
    }
}
