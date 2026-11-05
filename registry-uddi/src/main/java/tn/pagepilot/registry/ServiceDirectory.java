package tn.pagepilot.registry;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.net.URI;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.springframework.stereotype.Service;
import tn.pagepilot.registry.soap.generated.ServiceRecord;

/** In-memory UDDI-like directory for the course demonstration. */
@Service
public class ServiceDirectory {
    static final int MAX_RECORDS = 1_000;
    private final ConcurrentMap<String, ServiceRecord> records = new ConcurrentHashMap<>();

    public synchronized boolean publish(ServiceRecord record) {
        if (record == null
                || blank(record.getServiceKey())
                || blank(record.getServiceName())
                || blank(record.getOrganizationKey())
                || blank(record.getBindingName())
                || !isHttpUrl(record.getWsdlUrl())
                || !isHttpUrl(record.getEndpointUrl())) {
            return false;
        }
        ServiceRecord copy = copy(record);
        ServiceRecord existing = records.get(copy.getServiceKey());
        if (existing == null && records.size() >= MAX_RECORDS) {
            return false;
        }
        if (existing == null) {
            records.put(copy.getServiceKey(), copy);
        }
        if (existing == null) {
            return true;
        }
        return same(existing, copy);
    }

    public List<ServiceRecord> find(String nameOrCategory) {
        String query = nameOrCategory == null ? "" : nameOrCategory.strip().toLowerCase(Locale.ROOT);
        return records.values().stream()
                .filter(record -> query.isEmpty()
                        || record.getServiceName().toLowerCase(Locale.ROOT).contains(query)
                        || record.getBindingName().toLowerCase(Locale.ROOT).contains(query))
                .sorted(Comparator.comparing(ServiceRecord::getServiceName)
                        .thenComparing(ServiceRecord::getServiceKey))
                .limit(100)
                .map(ServiceDirectory::copy)
                .toList();
    }

    public ServiceRecord get(String serviceKey) {
        if (serviceKey == null) {
            return null;
        }
        ServiceRecord record = records.get(serviceKey);
        return record == null ? null : copy(record);
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static boolean isHttpUrl(String value) {
        if (blank(value)) {
            return false;
        }
        try {
            URI uri = URI.create(value);
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && uri.getHost() != null
                    && uri.getUserInfo() == null
                    && uri.getFragment() == null;
        } catch (IllegalArgumentException invalidUri) {
            return false;
        }
    }

    private static boolean same(ServiceRecord first, ServiceRecord second) {
        return Objects.equals(first.getOrganizationKey(), second.getOrganizationKey())
                && Objects.equals(first.getServiceName(), second.getServiceName())
                && Objects.equals(first.getWsdlUrl(), second.getWsdlUrl())
                && Objects.equals(first.getEndpointUrl(), second.getEndpointUrl())
                && Objects.equals(first.getBindingName(), second.getBindingName());
    }

    static ServiceRecord copy(ServiceRecord source) {
        ServiceRecord result = new ServiceRecord();
        result.setServiceKey(source.getServiceKey());
        result.setServiceName(source.getServiceName());
        result.setOrganizationKey(source.getOrganizationKey());
        result.setWsdlUrl(source.getWsdlUrl());
        result.setEndpointUrl(source.getEndpointUrl());
        result.setBindingName(source.getBindingName());
        return result;
    }
}
