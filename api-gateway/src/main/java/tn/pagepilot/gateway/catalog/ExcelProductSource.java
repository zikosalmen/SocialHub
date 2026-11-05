package tn.pagepilot.gateway.catalog;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public final class ExcelProductSource extends TabularProductSource {
    public ExcelProductSource() {
        ExcelSecurityLimits.configureLimits();
    }

    @Override
    public SourceType type() {
        return SourceType.EXCEL;
    }

    @Override
    protected List<List<String>> readRows(MultipartFile file) {
        checkFileSize(file);
        if (file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            throw new CatalogImportException("FILE_TYPE_INVALID", "Choose an .xlsx workbook");
        }
        try {
            byte[] bytes = file.getBytes();
            if (bytes.length < 4 || bytes[0] != 'P' || bytes[1] != 'K') {
                throw new CatalogImportException("FILE_TYPE_INVALID", "The file is not a valid .xlsx workbook");
            }
            try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
                if (workbook.getNumberOfSheets() == 0) {
                    throw new CatalogImportException("WORKBOOK_EMPTY", "The workbook has no sheets");
                }
                var sheet = workbook.getSheetAt(0);
                if (sheet.getLastRowNum() > MAX_DATA_ROWS) {
                    throw new CatalogImportException("TOO_MANY_ROWS", "The workbook may contain at most 10,000 product rows");
                }
                DataFormatter formatter = new DataFormatter(Locale.ROOT);
                List<List<String>> rows = new ArrayList<>();
                for (int rowIndex = 0; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                    Row row = sheet.getRow(rowIndex);
                    if (row == null) {
                        rows.add(List.of());
                        continue;
                    }
                    int lastCell = row.getLastCellNum();
                    if (lastCell > 50) {
                        throw new CatalogImportException("TOO_MANY_COLUMNS", "The workbook may contain at most 50 columns");
                    }
                    List<String> cells = new ArrayList<>(Math.max(0, lastCell));
                    for (int column = 0; column < lastCell; column++) {
                        var cell = row.getCell(column, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
                        cells.add(cell == null ? "" : formatter.formatCellValue(cell));
                    }
                    rows.add(List.copyOf(cells));
                }
                return List.copyOf(rows);
            }
        } catch (CatalogImportException known) {
            throw known;
        } catch (IOException | RuntimeException invalidWorkbook) {
            throw new CatalogImportException("EXCEL_INVALID", "The Excel workbook could not be read safely");
        }
    }
}
