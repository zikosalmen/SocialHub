package tn.pagepilot.gateway.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.mock.web.MockMultipartFile;

class CatalogConnectorSecurityTest {
    private final CsvProductSource csv = new CsvProductSource();

    @Test
    void csvPreviewKeepsGoodRowsAndReportsBadRowsWithoutReturningTheirContents() {
        MockMultipartFile file = new MockMultipartFile("file", "products.csv", "text/csv", """
                id,name,category,price,currency,stock
                p-1,Tea,Drinks,12.50,TND,4
                p-2,Missing price,Drinks,nope,TND,3
                p-3,Juice,Drinks,7.00,TND,8
                """.getBytes(java.nio.charset.StandardCharsets.UTF_8));

        CatalogDtos.Preview result = csv.preview(new ImportContext(file, null, Map.of(), null, null, null, null));

        assertThat(result.validRows()).isEqualTo(2);
        assertThat(result.sample()).extracting(ProductRecord::id).containsExactly("p-1", "p-3");
        assertThat(result.errors()).hasSize(1);
        assertThat(result.errors().getFirst().row()).isEqualTo(3);
        assertThat(result.errors().getFirst().message()).doesNotContain("nope");
    }

    @Test
    void csvRejectsDuplicateIdsAndNonHttpsProductLinks() {
        MockMultipartFile duplicate = csvFile("p-1,Tea,Drinks,12.50,TND,4\np-1,More tea,Drinks,9.00,TND,2");
        assertThatThrownBy(() -> csv.load(new ImportContext(duplicate, null, Map.of(), null, null, null, null)))
                .isInstanceOf(CatalogImportException.class)
                .hasMessageContaining("Row 3");

        MockMultipartFile unsafeUrl = new MockMultipartFile("file", "products.csv", "text/csv", (
                "id,name,category,price,currency,stock,url\np-1,Tea,Drinks,12.50,TND,4,http://127.0.0.1/admin")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        assertThatThrownBy(() -> csv.load(new ImportContext(unsafeUrl, null, Map.of(), null, null, null, null)))
                .isInstanceOf(CatalogImportException.class);
    }

    @Test
    void excelConnectorReadsOnlyBoundedXlsxRowsWithoutEvaluatingFormulas() throws Exception {
        byte[] workbookBytes;
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet("Products");
            var header = sheet.createRow(0);
            List<String> headers = List.of("id", "name", "category", "price", "currency", "stock");
            for (int column = 0; column < headers.size(); column++) {
                header.createCell(column).setCellValue(headers.get(column));
            }
            var row = sheet.createRow(1);
            List<String> values = List.of("p-1", "Tea", "Drinks", "12.50", "TND", "4");
            for (int column = 0; column < values.size(); column++) {
                row.createCell(column).setCellValue(values.get(column));
            }
            row.createCell(6).setCellFormula("1+1");
            workbook.write(output);
            workbookBytes = output.toByteArray();
        }
        MockMultipartFile file = new MockMultipartFile("file", "products.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", workbookBytes);
        List<ProductRecord> products = new ExcelProductSource().load(new ImportContext(file, null, Map.of(), null, null, null, null));
        assertThat(products).singleElement().extracting(ProductRecord::name).isEqualTo("Tea");
    }

    @Test
    void xmlConnectorAcceptsCanonicalCatalogueAndRejectsExternalEntities() throws Exception {
        XmlProductSource xml = new XmlProductSource();
        MockMultipartFile valid = new MockMultipartFile("file", "catalogue.xml", "application/xml",
                getClass().getResourceAsStream("/examples/catalogue-valid.xml").readAllBytes());
        List<ProductRecord> products = xml.load(new ImportContext(valid, null, Map.of(), null, null, null, null));
        assertThat(products).hasSize(2);
        assertThat(products.getFirst().price()).isEqualByComparingTo("3.80");

        MockMultipartFile xxe = new MockMultipartFile("file", "catalogue.xml", "application/xml", """
                <?xml version="1.0"?>
                <!DOCTYPE catalogue [<!ENTITY xxe SYSTEM "file:///windows/win.ini">]>
                <catalogue xmlns="urn:pagepilot:catalogue:v1">
                  <product id="p-1" currency="TND">
                    <name>&xxe;</name><category>Drinks</category><price>1.00</price><stock>1</stock>
                  </product>
                </catalogue>
                """.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        assertThatThrownBy(() -> xml.load(new ImportContext(xxe, null, Map.of(), null, null, null, null)))
                .isInstanceOf(CatalogImportException.class)
                .hasMessageContaining("invalid");
    }

    @Test
    void restConnectorRejectsUnsafeSchemesCredentialsPortsAndPrivateAddresses() throws Exception {
        assertThatThrownBy(() -> RestProductSource.validateUri("http://products.example.com/items"))
                .isInstanceOf(CatalogImportException.class);
        assertThatThrownBy(() -> RestProductSource.validateUri("https://user:secret@products.example.com/items"))
                .isInstanceOf(CatalogImportException.class);
        assertThatThrownBy(() -> RestProductSource.validateUri("https://products.example.com:8443/items"))
                .isInstanceOf(CatalogImportException.class);

        assertThat(RestProductSource.isPublicUnicast(InetAddress.getByName("8.8.8.8"))).isTrue();
        assertThat(RestProductSource.isPublicUnicast(InetAddress.getByName("127.0.0.1"))).isFalse();
        assertThat(RestProductSource.isPublicUnicast(InetAddress.getByName("10.0.0.8"))).isFalse();
        assertThat(RestProductSource.isPublicUnicast(InetAddress.getByName("100.64.0.1"))).isFalse();
        assertThat(RestProductSource.isPublicUnicast(InetAddress.getByName("fd00::1"))).isFalse();
    }

    @Test
    void databaseConnectorRejectsUnlistedRelationBeforeOpeningAnyConnection() {
        DatabaseProductSource database = new DatabaseProductSource("db.example.com:5432", "products");
        CatalogDtos.DatabaseImportRequest request = new CatalogDtos.DatabaseImportRequest(
                CatalogDtos.DatabaseType.POSTGRESQL, "db.example.com", 5432, "shop", "reader", "secret",
                "products;DROP TABLE users", Map.of(
                        "id", "id", "name", "name", "category", "category", "price", "price",
                        "currency", "currency", "stock", "stock"));
        assertThatThrownBy(() -> database.load(new ImportContext(null, null, Map.of(), null, request, null, null)))
                .isInstanceOf(CatalogImportException.class)
                .hasMessageContaining("not operator-allowlisted");
    }

    @Test
    void commonProductValidationRejectsValuesThatCannotBeSafelyNormalized() {
        ProductRecord product = new ProductRecord("p-1", "Tea", "Drinks", null,
                new BigDecimal("-0.01"), null, "TND", 0, null);
        assertThatThrownBy(() -> ProductRecordValidator.validate(product))
                .isInstanceOf(CatalogImportException.class)
                .hasMessageContaining("price");
    }

    @Test
    void sqlDumpConnectorParsesInsertsAndExtractsProductRows() {
        SqlDumpProductSource sqlSource = new SqlDumpProductSource();
        String sql = """
                -- Dump export from MySQL
                CREATE TABLE `products` (`id` varchar(32), `name` varchar(255));
                /* Multi-row insert */
                INSERT INTO `products` (`id`, `name`, `category`, `price`, `currency`, `stock`, `description`) VALUES
                ('SQL-001', 'Pain de campagne', 'Boulangerie', 2.80, 'TND', 25, 'Pain au levain frais'),
                ('SQL-002', 'Croissant', 'Viennoiserie', 1.50, 'TND', 50, 'Pur beurre AOC');
                """;
        MockMultipartFile file = new MockMultipartFile("file", "dump.sql", "application/sql",
                sql.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        List<ProductRecord> records = sqlSource.load(new ImportContext(file, null, Map.of(), null, null, null, null));
        assertThat(records).hasSize(2);
        assertThat(records.get(0).id()).isEqualTo("SQL-001");
        assertThat(records.get(0).name()).isEqualTo("Pain de campagne");
        assertThat(records.get(0).price()).isEqualByComparingTo("2.80");
        assertThat(records.get(1).id()).isEqualTo("SQL-002");
        assertThat(records.get(1).stock()).isEqualTo(50);
    }

    @Test
    void mongoDumpConnectorParsesJsonArrayAndJsonLines() {
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        MongoDumpProductSource mongoSource = new MongoDumpProductSource(mapper);

        // Test JSON array with extended JSON ($oid, $numberDecimal)
        String jsonArray = """
                [
                  {
                    "_id": {"$oid": "64f1a2b3c4d5e6f7a8b9c0d1"},
                    "name": "Baguette Tradition",
                    "category": "Boulangerie",
                    "price": {"$numberDecimal": "1.20"},
                    "currency": "TND",
                    "stock": {"$numberInt": "30"}
                  },
                  {
                    "_id": "MONGO-002",
                    "name": "Eclair Chocolat",
                    "category": "Patisserie",
                    "price": 3.50,
                    "currency": "TND",
                    "stock": 15
                  }
                ]
                """;
        MockMultipartFile file1 = new MockMultipartFile("file", "export.json", "application/json",
                jsonArray.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        List<ProductRecord> records1 = mongoSource.load(new ImportContext(file1, null, Map.of(), null, null, null, null));
        assertThat(records1).hasSize(2);
        assertThat(records1.get(0).id()).isEqualTo("64f1a2b3c4d5e6f7a8b9c0d1");
        assertThat(records1.get(0).name()).isEqualTo("Baguette Tradition");
        assertThat(records1.get(0).price()).isEqualByComparingTo("1.20");
        assertThat(records1.get(1).id()).isEqualTo("MONGO-002");

        // Test JSON Lines (mongoexport default format)
        String jsonLines = """
                {"_id":"JL-01","name":"Produit 1","category":"Cat 1","price":10.0,"currency":"TND","stock":5}
                {"_id":"JL-02","name":"Produit 2","category":"Cat 2","price":20.0,"currency":"TND","stock":10}
                """;
        MockMultipartFile file2 = new MockMultipartFile("file", "export.jsonl", "application/x-ndjson",
                jsonLines.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        List<ProductRecord> records2 = mongoSource.load(new ImportContext(file2, null, Map.of(), null, null, null, null));
        assertThat(records2).hasSize(2);
        assertThat(records2.get(0).id()).isEqualTo("JL-01");
        assertThat(records2.get(1).id()).isEqualTo("JL-02");
    }

    private static MockMultipartFile csvFile(String data) {
        return new MockMultipartFile("file", "products.csv", "text/csv",
                ("id,name,category,price,currency,stock\n" + data)
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

}


