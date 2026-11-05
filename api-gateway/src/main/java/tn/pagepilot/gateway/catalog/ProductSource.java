package tn.pagepilot.gateway.catalog;

import java.util.List;

/** Common adapter contract: every source produces normalized product records. */
public interface ProductSource {
    SourceType type();

    List<ProductRecord> load(ImportContext context);

    default CatalogDtos.Preview preview(ImportContext context) {
        throw new UnsupportedOperationException("Preview is available only for uploaded tabular files");
    }
}
