package tn.pagepilot.xmlcore;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Objects;
import org.xml.sax.SAXException;

/** Public entry point for validating untrusted XML against a caller-provided, self-contained XSD. */
public final class SafeXmlValidator {
    public static final int MAX_XML_BYTES = 1_000_000;
    public static final int MAX_XSD_BYTES = 1_000_000;

    private SafeXmlValidator() {
    }

    public static void validate(byte[] xml, byte[] xsd) throws IOException, SAXException {
        Objects.requireNonNull(xml, "xml must not be null");
        Objects.requireNonNull(xsd, "xsd must not be null");
        if (xml.length > MAX_XML_BYTES || xsd.length > MAX_XSD_BYTES) {
            throw new IOException("XML and XSD inputs must each be at most 1 MB");
        }
        var schema = XmlSecurity.compileSchema(new ByteArrayInputStream(xsd));
        XmlSecurity.validate(schema, xml);
    }
}
