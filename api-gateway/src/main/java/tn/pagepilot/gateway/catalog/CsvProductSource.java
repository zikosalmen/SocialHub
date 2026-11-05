package tn.pagepilot.gateway.catalog;

import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public final class CsvProductSource extends TabularProductSource {
    @Override
    public SourceType type() {
        return SourceType.CSV;
    }

    @Override
    protected List<List<String>> readRows(MultipartFile file) {
        checkFileSize(file);
        if (file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(java.util.Locale.ROOT).endsWith(".csv")) {
            throw new CatalogImportException("FILE_TYPE_INVALID", "Choose a .csv file");
        }
        var decoder = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT);
        List<List<String>> rows = new ArrayList<>();
        try (InputStreamReader reader = new InputStreamReader(file.getInputStream(), decoder);
             CSVParser parser = CSVFormat.DEFAULT.parse(reader)) {
            for (CSVRecord record : parser) {
                if (rows.size() > MAX_DATA_ROWS) {
                    throw new CatalogImportException("TOO_MANY_ROWS", "The file may contain at most 10,000 product rows");
                }
                if (record.size() > 50) {
                    throw new CatalogImportException("TOO_MANY_COLUMNS", "The file may contain at most 50 columns");
                }
                List<String> cells = new ArrayList<>(record.size());
                for (int index = 0; index < record.size(); index++) {
                    cells.add(record.get(index));
                }
                rows.add(List.copyOf(cells));
            }
        } catch (CatalogImportException known) {
            throw known;
        } catch (IOException | IllegalArgumentException invalidFile) {
            throw new CatalogImportException("CSV_INVALID", "The CSV file could not be read as UTF-8 data");
        }
        return List.copyOf(rows);
    }
}
