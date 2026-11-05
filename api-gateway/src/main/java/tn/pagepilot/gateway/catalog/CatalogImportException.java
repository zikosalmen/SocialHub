package tn.pagepilot.gateway.catalog;

public final class CatalogImportException extends RuntimeException {
    private final int row;
    private final String code;

    public CatalogImportException(String code, String message) {
        this(code, message, 0, null);
    }

    public CatalogImportException(String code, String message, int row, Throwable cause) {
        super(message, cause);
        this.code = code;
        this.row = row;
    }

    public int row() {
        return row;
    }

    public String code() {
        return code;
    }
}
