package tn.pagepilot.xmlcore;

import jakarta.xml.bind.JAXBContext;
import jakarta.xml.bind.JAXBException;
import jakarta.xml.bind.Marshaller;
import jakarta.xml.bind.Unmarshaller;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import javax.xml.stream.XMLStreamReader;
import javax.xml.stream.XMLStreamWriter;
import javax.xml.stream.XMLOutputFactory;
import javax.xml.validation.Schema;
import org.xml.sax.SAXException;
import tn.pagepilot.xmlcore.model.ProductCatalogue;

/** JAXB codec that validates both directions and uses hardened StAX for unmarshalling. */
public final class JaxbCatalogueCodec {
    private final JAXBContext context;
    private final Schema schema;

    public JaxbCatalogueCodec() {
        try (InputStream schemaStream = JaxbCatalogueCodec.class.getResourceAsStream("/xsd/catalogue.xsd")) {
            if (schemaStream == null) {
                throw new IllegalStateException("Missing catalogue schema resource");
            }
            context = JAXBContext.newInstance(ProductCatalogue.class);
            schema = XmlSecurity.compileSchema(schemaStream);
        } catch (JAXBException | IOException | SAXException exception) {
            throw new IllegalStateException("Could not initialize the catalogue JAXB codec", exception);
        }
    }

    public ProductCatalogue unmarshal(InputStream xml) throws IOException, SAXException, JAXBException {
        byte[] bytes = XmlSecurity.readBounded(xml);
        XmlSecurity.validate(schema, bytes);
        XMLStreamReader reader = null;
        try {
            reader = XmlSecurity.newSecureStaxFactory().createXMLStreamReader(new ByteArrayInputStream(bytes));
            Unmarshaller unmarshaller = context.createUnmarshaller();
            unmarshaller.setSchema(schema);
            return unmarshaller.unmarshal(reader, ProductCatalogue.class).getValue();
        } catch (javax.xml.stream.XMLStreamException exception) {
            throw new SAXException("Could not read catalogue using secure StAX", exception);
        } finally {
            if (reader != null) {
                try {
                    reader.close();
                } catch (javax.xml.stream.XMLStreamException ignored) {
                    // Closing an in-memory reader has no external side effects.
                }
            }
        }
    }

    public byte[] marshal(ProductCatalogue catalogue) throws JAXBException, IOException, SAXException {
        if (catalogue == null) {
            throw new IllegalArgumentException("catalogue must not be null");
        }
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            XMLStreamWriter writer = XMLOutputFactory.newDefaultFactory().createXMLStreamWriter(bytes, "UTF-8");
            Marshaller marshaller = context.createMarshaller();
            marshaller.setSchema(schema);
            marshaller.setProperty(Marshaller.JAXB_ENCODING, "UTF-8");
            marshaller.setProperty(Marshaller.JAXB_FORMATTED_OUTPUT, Boolean.TRUE);
            marshaller.marshal(catalogue, writer);
            writer.close();
            byte[] result = XmlSecurity.readBounded(bytes.toByteArray());
            XmlSecurity.validate(schema, result);
            return result;
        } catch (javax.xml.stream.XMLStreamException exception) {
            throw new JAXBException("Could not serialize catalogue as XML", exception);
        }
    }
}
