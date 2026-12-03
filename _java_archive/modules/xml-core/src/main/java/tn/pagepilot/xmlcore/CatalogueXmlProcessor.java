package tn.pagepilot.xmlcore;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import javax.xml.XMLConstants;
import javax.xml.namespace.NamespaceContext;
import javax.xml.namespace.QName;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.xpath.XPath;
import javax.xml.xpath.XPathConstants;
import javax.xml.xpath.XPathExpression;
import javax.xml.xpath.XPathExpressionException;
import javax.xml.xpath.XPathFactory;
import javax.xml.xpath.XPathFactoryConfigurationException;
import javax.xml.validation.Schema;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

/**
 * Validates client catalogues and searches them with a parameterized XPath 1.0 expression.
 */
public final class CatalogueXmlProcessor {
    public static final String CATALOGUE_NAMESPACE = "urn:pagepilot:catalogue:v1";
    private static final String SCHEMA_RESOURCE = "/xsd/catalogue.xsd";
    private static final String PRODUCT_QUERY =
            "/cat:catalogue/cat:product["
                    + "($category = '' or cat:category = $category)"
                    + " and ($maxPrice <= 0 or number(cat:price) <= $maxPrice)"
                    + " and (not($inStockOnly) or number(cat:stock) > 0)]";

    private final Schema schema;

    public CatalogueXmlProcessor() {
        try (InputStream schemaStream = CatalogueXmlProcessor.class.getResourceAsStream(SCHEMA_RESOURCE)) {
            if (schemaStream == null) {
                throw new IllegalStateException("Missing catalogue schema resource: " + SCHEMA_RESOURCE);
            }
            this.schema = XmlSecurity.compileSchema(schemaStream);
        } catch (IOException | SAXException exception) {
            throw new IllegalStateException("Could not load the PagePilot catalogue schema", exception);
        }
    }

    public void validateCatalogue(InputStream xml) throws IOException, SAXException {
        XmlSecurity.validate(schema, XmlSecurity.readBounded(xml));
    }

    public List<ProductMatch> findProducts(
            InputStream xml,
            String category,
            BigDecimal maxPrice,
            boolean inStockOnly)
            throws IOException, SAXException, ParserConfigurationException,
            XPathExpressionException, XPathFactoryConfigurationException {
        byte[] bytes = XmlSecurity.readBounded(xml);
        XmlSecurity.validate(schema, bytes);
        Document document = XmlSecurity.parseDocument(bytes);

        Map<QName, Object> variables = new HashMap<>();
        variables.put(new QName("category"), category == null ? "" : category.strip());
        variables.put(new QName("maxPrice"), maxPrice == null ? 0.0d : maxPrice.doubleValue());
        variables.put(new QName("inStockOnly"), inStockOnly);

        XPathFactory xpathFactory = XPathFactory.newDefaultInstance();
        xpathFactory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        XPath xpath = xpathFactory.newXPath();
        xpath.setNamespaceContext(new CatalogueNamespaceContext());
        xpath.setXPathVariableResolver(variables::get);
        XPathExpression expression = xpath.compile(PRODUCT_QUERY);
        NodeList nodes = (NodeList) expression.evaluate(document, XPathConstants.NODESET);

        List<ProductMatch> matches = new ArrayList<>(nodes.getLength());
        for (int index = 0; index < nodes.getLength(); index++) {
            Element product = (Element) nodes.item(index);
            matches.add(new ProductMatch(
                    product.getAttribute("id"),
                    childText(product, "name"),
                    childText(product, "category"),
                    new BigDecimal(childText(product, "price")),
                    optionalDecimal(product, "discountedPrice"),
                    product.getAttribute("currency"),
                    Integer.parseInt(childText(product, "stock")),
                    childText(product, "description"),
                    childText(product, "url")));
        }
        return List.copyOf(matches);
    }

    /** Finds catalogue products by safe XPath variables; query text is never compiled as XPath. */
    public List<ProductMatch> findProductsByKeywords(InputStream xml, List<String> keywords, int limit)
            throws IOException, SAXException, ParserConfigurationException,
            XPathExpressionException, XPathFactoryConfigurationException {
        if (limit < 1 || limit > 20) {
            throw new IllegalArgumentException("Product search limit must be between 1 and 20");
        }
        List<String> terms = keywords == null ? List.of() : keywords.stream()
                .map(value -> value == null ? "" : value.strip().toLowerCase(Locale.ROOT))
                .filter(value -> value.matches("[\\p{L}\\p{N}]{2,40}"))
                .distinct().limit(8).toList();
        if (terms.isEmpty()) return List.of();

        byte[] bytes = XmlSecurity.readBounded(xml);
        XmlSecurity.validate(schema, bytes);
        Document document = XmlSecurity.parseDocument(bytes);
        String uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        String lowercase = "abcdefghijklmnopqrstuvwxyz";
        String searchable = "translate(concat(cat:name, ' ', cat:category, ' ', cat:description), $upper, $lower)";
        String predicates = terms.stream().map(term -> "contains(" + searchable + ", $" + termVariable(terms.indexOf(term)) + ")")
                .collect(java.util.stream.Collectors.joining(" or "));
        Map<QName, Object> variables = new HashMap<>();
        variables.put(new QName("upper"), uppercase);
        variables.put(new QName("lower"), lowercase);
        for (int index = 0; index < terms.size(); index++) {
            variables.put(new QName(termVariable(index)), terms.get(index));
        }
        XPathFactory xpathFactory = XPathFactory.newDefaultInstance();
        xpathFactory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        XPath xpath = xpathFactory.newXPath();
        xpath.setNamespaceContext(new CatalogueNamespaceContext());
        xpath.setXPathVariableResolver(variables::get);
        NodeList nodes = (NodeList) xpath.compile("/cat:catalogue/cat:product[" + predicates + "]")
                .evaluate(document, XPathConstants.NODESET);
        List<ProductMatch> matches = new ArrayList<>(nodes.getLength());
        for (int index = 0; index < nodes.getLength(); index++) {
            Element product = (Element) nodes.item(index);
            matches.add(new ProductMatch(product.getAttribute("id"), childText(product, "name"),
                    childText(product, "category"), new BigDecimal(childText(product, "price")),
                    optionalDecimal(product, "discountedPrice"), product.getAttribute("currency"),
                    Integer.parseInt(childText(product, "stock")), childText(product, "description"),
                    childText(product, "url")));
        }
        return matches.stream().sorted((left, right) -> Integer.compare(
                keywordScore(right, terms), keywordScore(left, terms))).limit(limit).toList();
    }

    private static String termVariable(int index) {
        return "term" + index;
    }

    private static int keywordScore(ProductMatch product, List<String> terms) {
        String desc = product.description() == null ? "" : product.description();
        String content = (product.name() + " " + product.category() + " " + desc)
                .toLowerCase(Locale.ROOT);
        return (int) terms.stream().filter(content::contains).count();
    }

    private static String childText(Element parent, String localName) {
        NodeList children = parent.getElementsByTagNameNS(CATALOGUE_NAMESPACE, localName);
        if (children.getLength() == 0) {
            return "";
        }
        Node child = children.item(0);
        return child == null ? "" : child.getTextContent().strip();
    }

    private static BigDecimal optionalDecimal(Element parent, String localName) {
        String value = childText(parent, localName);
        return value.isEmpty() ? null : new BigDecimal(value);
    }

    private static final class CatalogueNamespaceContext implements NamespaceContext {
        @Override
        public String getNamespaceURI(String prefix) {
            if (prefix == null) {
                throw new IllegalArgumentException("prefix must not be null");
            }
            return "cat".equals(prefix) ? CATALOGUE_NAMESPACE : XMLConstants.NULL_NS_URI;
        }

        @Override
        public String getPrefix(String namespaceUri) {
            return CATALOGUE_NAMESPACE.equals(namespaceUri) ? "cat" : null;
        }

        @Override
        public java.util.Iterator<String> getPrefixes(String namespaceUri) {
            String prefix = getPrefix(namespaceUri);
            return prefix == null ? java.util.Collections.emptyIterator()
                    : java.util.Collections.singleton(prefix).iterator();
        }
    }
}
