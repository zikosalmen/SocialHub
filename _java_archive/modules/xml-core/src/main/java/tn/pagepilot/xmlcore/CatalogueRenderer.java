package tn.pagepilot.xmlcore;

import java.io.IOException;
import java.io.InputStream;
import java.io.StringWriter;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerException;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import org.w3c.dom.Document;
import org.xml.sax.SAXException;

/** Renders a validated catalogue using the bundled, trusted XSLT stylesheet. */
public final class CatalogueRenderer {
    private static final String STYLESHEET_RESOURCE = "/xslt/catalogue-render.xsl";
    private final Schema schema;

    public CatalogueRenderer() {
        try (InputStream schemaStream = CatalogueRenderer.class.getResourceAsStream("/xsd/catalogue.xsd")) {
            if (schemaStream == null) {
                throw new IllegalStateException("Missing catalogue schema resource");
            }
            schema = XmlSecurity.compileSchema(schemaStream);
        } catch (IOException | SAXException exception) {
            throw new IllegalStateException("Could not load the PagePilot catalogue schema", exception);
        }
    }

    public String render(InputStream xml)
            throws IOException, SAXException, ParserConfigurationException, TransformerException {
        byte[] bytes = XmlSecurity.readBounded(xml);
        XmlSecurity.validate(schema, bytes);
        Document document = XmlSecurity.parseDocument(bytes);
        try (InputStream stylesheet = CatalogueRenderer.class.getResourceAsStream(STYLESHEET_RESOURCE)) {
            if (stylesheet == null) {
                throw new IllegalStateException("Missing trusted XSLT resource: " + STYLESHEET_RESOURCE);
            }
            StreamSource styleSource = new StreamSource(stylesheet);
            styleSource.setSystemId("urn:pagepilot:trusted:catalogue-render.xsl");
            Transformer transformer = XmlSecurity.newSecureTransformerFactory().newTransformer(styleSource);
            StringWriter result = new StringWriter();
            transformer.transform(new DOMSource(document), new StreamResult(result));
            return result.toString();
        }
    }
}
