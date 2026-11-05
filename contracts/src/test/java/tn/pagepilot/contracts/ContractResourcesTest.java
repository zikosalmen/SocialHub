package tn.pagepilot.contracts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.util.List;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Document;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

class ContractResourcesTest {
    private static final String WSDL_NAMESPACE = "http://schemas.xmlsoap.org/wsdl/";

    @Test
    void allXsdFilesCompile() throws Exception {
        for (String schemaPath : List.of(
                "/xsd/catalogue.xsd", "/xsd/messages.xsd", "/xsd/profile.xsd", "/xsd/service-types.xsd")) {
            try (InputStream schemaStream = resource(schemaPath)) {
                assertNotNull(compile(schemaStream), schemaPath);
            }
        }
    }

    @Test
    void allWsdlsAreWellFormedAndExposeAServicePort() throws Exception {
        for (String wsdlPath : List.of(
                "/wsdl/profile.wsdl", "/wsdl/page-connection.wsdl", "/wsdl/knowledge.wsdl",
                "/wsdl/conversation.wsdl", "/wsdl/content.wsdl", "/wsdl/registry.wsdl")) {
            try (InputStream wsdlStream = resource(wsdlPath)) {
                DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultNSInstance();
                factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
                factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
                factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
                factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
                Document document = factory.newDocumentBuilder().parse(new InputSource(wsdlStream));
                assertEquals(WSDL_NAMESPACE, document.getDocumentElement().getNamespaceURI(), wsdlPath);
                assertEquals("definitions", document.getDocumentElement().getLocalName(), wsdlPath);
                NodeList services = document.getElementsByTagNameNS(WSDL_NAMESPACE, "service");
                NodeList ports = document.getElementsByTagNameNS(WSDL_NAMESPACE, "port");
                assertTrue(services.getLength() > 0, wsdlPath + " has no service");
                assertTrue(ports.getLength() > 0, wsdlPath + " has no port");
            }
        }
    }

    @Test
    void canonicalMessageAndProfileExamplesPassTheirSchemas() throws Exception {
        validateExample("/xsd/messages.xsd", "/examples/message-comment.xml");
        validateExample("/xsd/profile.xsd", "/examples/profile-valid.xml");
    }

    private static void validateExample(String schemaPath, String examplePath) throws Exception {
        Schema schema;
        try (InputStream schemaStream = resource(schemaPath)) {
            schema = compile(schemaStream);
        }
        try (InputStream example = resource(examplePath)) {
            schema.newValidator().validate(new StreamSource(example));
        }
    }

    private static Schema compile(InputStream schemaStream) throws Exception {
        SchemaFactory factory = SchemaFactory.newDefaultInstance();
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        return factory.newSchema(new StreamSource(schemaStream));
    }

    private static InputStream resource(String path) {
        InputStream stream = ContractResourcesTest.class.getResourceAsStream(path);
        if (stream == null) throw new IllegalStateException("Missing contract resource: " + path);
        return stream;
    }
}
