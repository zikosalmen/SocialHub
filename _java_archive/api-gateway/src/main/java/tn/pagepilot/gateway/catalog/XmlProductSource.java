package tn.pagepilot.gateway.catalog;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.xml.sax.SAXException;
import tn.pagepilot.xmlcore.JaxbCatalogueCodec;
import tn.pagepilot.xmlcore.SafeXmlValidator;
import tn.pagepilot.xmlcore.model.Product;
import tn.pagepilot.xmlcore.model.ProductCatalogue;

/** Accepts canonical PagePilot catalogues and optional, self-contained customer XSDs. */
@Component
public final class XmlProductSource implements ProductSource {
    private static final int MAX_XML_BYTES = 1_000_000;
    private final JaxbCatalogueCodec codec = new JaxbCatalogueCodec();

    @Override
    public SourceType type() {
        return SourceType.XML;
    }

    @Override
    public List<ProductRecord> load(ImportContext context) {
        MultipartFile file = context.file();
        if (file == null || file.isEmpty()) {
            throw new CatalogImportException("FILE_REQUIRED", "Choose a non-empty XML file");
        }
        if (file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xml")) {
            throw new CatalogImportException("FILE_TYPE_INVALID", "Choose an .xml file");
        }
        if (file.getSize() > MAX_XML_BYTES) {
            throw new CatalogImportException("FILE_TOO_LARGE", "The XML catalogue must not exceed 1 MB");
        }
        MultipartFile xsd = context.xsd();
        if (xsd != null && !xsd.isEmpty() && xsd.getSize() > SafeXmlValidator.MAX_XSD_BYTES) {
            throw new CatalogImportException("XSD_TOO_LARGE", "The XSD must not exceed 1 MB");
        }
        try {
            byte[] xml = file.getBytes();
            if (xsd != null && !xsd.isEmpty()) {
                SafeXmlValidator.validate(xml, xsd.getBytes());
            }
            ProductCatalogue catalogue = codec.unmarshal(new ByteArrayInputStream(xml));
            if (catalogue.getProducts().size() > 10_000) {
                throw new CatalogImportException("TOO_MANY_ROWS", "A catalogue may contain at most 10,000 products");
            }
            List<ProductRecord> records = new ArrayList<>(catalogue.getProducts().size());
            Set<String> ids = new HashSet<>();
            for (Product product : catalogue.getProducts()) {
                ProductRecord record = ProductRecordValidator.validate(new ProductRecord(
                        product.getId(), product.getName(), product.getCategory(), product.getDescription(),
                        product.getPrice(), product.getDiscountedPrice(), product.getCurrency(),
                        product.getStock(), product.getUrl()));
                if (!ids.add(record.id())) {
                    throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "A product id occurs more than once");
                }
                records.add(record);
            }
            return List.copyOf(records);
        } catch (CatalogImportException known) {
            throw known;
        } catch (IOException | SAXException | jakarta.xml.bind.JAXBException | RuntimeException invalidXml) {
            throw new CatalogImportException("XML_INVALID", "The XML file is invalid or does not match the canonical catalogue format");
        }
    }
}
