package tn.pagepilot.gateway.catalog;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.xml.sax.SAXException;
import jakarta.xml.bind.JAXBException;
import tn.pagepilot.xmlcore.JaxbCatalogueCodec;
import tn.pagepilot.xmlcore.model.Product;
import tn.pagepilot.xmlcore.model.ProductCatalogue;

/** Persists a tenant catalogue and its import diff atomically. */
@Service
public class CatalogPersistenceService {
    private final CatalogRepository repository;
    private final JaxbCatalogueCodec codec = new JaxbCatalogueCodec();
    private final Clock clock;

    public CatalogPersistenceService(CatalogRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional
    public CatalogDtos.ImportResult saveSuccess(UUID tenantId, SourceType source, List<ProductRecord> records) {
        repository.lockTenant(tenantId);
        Instant now = clock.instant();
        ProductCatalogue next = toCatalogue(records, source, now);
        Map<String, ProductRecord> before = repository.findCatalogue(tenantId)
                .map(stored -> recordsById(decode(stored.xml())))
                .orElseGet(Map::of);
        Map<String, ProductRecord> after = recordsById(records);
        int added = 0;
        int updated = 0;
        for (var entry : after.entrySet()) {
            ProductRecord previous = before.get(entry.getKey());
            if (previous == null) {
                added++;
            } else if (!previous.equals(entry.getValue())) {
                updated++;
            }
        }
        int removed = (int) before.keySet().stream().filter(id -> !after.containsKey(id)).count();
        String xml = encode(next);
        repository.saveCatalogue(tenantId, xml, records.size(), now);
        CatalogDtos.ImportResult result = new CatalogDtos.ImportResult(
                UUID.randomUUID(), source.name(), "SUCCEEDED", records.size(), added, updated, removed, now);
        repository.saveHistory(result, tenantId, null);
        return result;
    }

    @Transactional
    public CatalogDtos.ImportResult saveFailure(UUID tenantId, SourceType source, String safeErrorCode) {
        Instant now = clock.instant();
        CatalogDtos.ImportResult result = new CatalogDtos.ImportResult(
                UUID.randomUUID(), source.name(), "FAILED", 0, 0, 0, 0, now);
        repository.saveHistory(result, tenantId, safeErrorCode);
        return result;
    }

    @Transactional(readOnly = true)
    public CatalogDtos.CurrentCatalogue current(UUID tenantId) {
        return repository.findCatalogue(tenantId)
                .map(value -> new CatalogDtos.CurrentCatalogue(value.xml(), value.productCount(), value.updatedAt()))
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public CatalogDtos.ImportHistory history(UUID tenantId) {
        return new CatalogDtos.ImportHistory(repository.history(tenantId));
    }

    private String encode(ProductCatalogue catalogue) {
        try {
            return new String(codec.marshal(catalogue), StandardCharsets.UTF_8);
        } catch (JAXBException | java.io.IOException | SAXException invalidCatalogue) {
            throw new CatalogImportException("CATALOGUE_SERIALIZATION_FAILED", "The product data could not be serialized safely");
        }
    }

    private List<ProductRecord> decode(String xml) {
        try {
            ProductCatalogue catalogue = codec.unmarshal(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
            return catalogue.getProducts().stream().map(product -> new ProductRecord(
                    product.getId(), product.getName(), product.getCategory(), product.getDescription(),
                    product.getPrice(), product.getDiscountedPrice(), product.getCurrency(),
                    product.getStock(), product.getUrl())).toList();
        } catch (JAXBException | java.io.IOException | SAXException invalidStoredCatalogue) {
            throw new CatalogImportException("STORED_CATALOGUE_INVALID", "The stored catalogue could not be read safely");
        }
    }

    private static ProductCatalogue toCatalogue(List<ProductRecord> records, SourceType source, Instant now) {
        ProductCatalogue catalogue = new ProductCatalogue();
        catalogue.setSourceSystem("PAGEPILOT_" + source.name());
        catalogue.setSyncedAt(now.toString());
        catalogue.setProducts(records.stream().map(record -> {
            Product product = new Product();
            product.setId(record.id());
            product.setName(record.name());
            product.setCategory(record.category());
            product.setDescription(record.description());
            product.setPrice(record.price());
            product.setDiscountedPrice(record.discountedPrice());
            product.setCurrency(record.currency());
            product.setStock(record.stock());
            product.setUrl(record.url());
            return product;
        }).toList());
        return catalogue;
    }

    private static Map<String, ProductRecord> recordsById(List<ProductRecord> records) {
        Map<String, ProductRecord> result = new HashMap<>();
        Set<String> ids = new HashSet<>();
        for (ProductRecord product : records) {
            ProductRecord valid = ProductRecordValidator.validate(product);
            if (!ids.add(valid.id())) {
                throw new CatalogImportException("DUPLICATE_PRODUCT_ID", "A product id occurs more than once");
            }
            result.put(valid.id(), valid);
        }
        return Map.copyOf(result);
    }
}
