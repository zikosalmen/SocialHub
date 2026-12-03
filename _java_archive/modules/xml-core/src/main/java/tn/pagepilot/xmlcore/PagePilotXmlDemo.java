package tn.pagepilot.xmlcore;

import java.io.InputStream;
import java.math.BigDecimal;

/** Small runnable TP1 walkthrough using the catalogue contract bundled in contracts/. */
public final class PagePilotXmlDemo {
    private PagePilotXmlDemo() {
    }

    public static void main(String[] args) throws Exception {
        CatalogueXmlProcessor processor = new CatalogueXmlProcessor();
        try (InputStream catalogue = resource("/examples/catalogue-valid.xml")) {
            processor.validateCatalogue(catalogue);
            System.out.println("XSD: catalogue valide");
        }
        try (InputStream catalogue = resource("/examples/catalogue-valid.xml")) {
            System.out.println("XPath: produits disponibles <= 10 TND");
            for (ProductMatch product : processor.findProducts(catalogue, null, new BigDecimal("10.00"), true)) {
                System.out.printf("  %s — %s (%s TND), stock=%d%n",
                        product.id(), product.name(), product.price(), product.stock());
            }
        }
        try (InputStream catalogue = resource("/examples/catalogue-valid.xml")) {
            String rendered = new CatalogueRenderer().render(catalogue);
            System.out.println("XSLT: rendu plainText + aperçu HTML produit (" + rendered.length() + " caractères)");
        }
        try (InputStream catalogue = resource("/examples/catalogue-valid.xml")) {
            var mapped = new JaxbCatalogueCodec().unmarshal(catalogue);
            System.out.println("JAXB: " + mapped.getProducts().size() + " produits mappés en objets Java");
        }
    }

    private static InputStream resource(String path) {
        InputStream stream = PagePilotXmlDemo.class.getResourceAsStream(path);
        if (stream == null) {
            throw new IllegalStateException("Missing demo resource: " + path);
        }
        return stream;
    }
}
