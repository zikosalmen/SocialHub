package tn.pagepilot.registry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import tn.pagepilot.registry.soap.generated.ServiceRecord;

class ServiceDirectoryTest {
    @Test
    void publishesIdempotentlyAndReturnsDetachedRecords() {
        ServiceDirectory directory = new ServiceDirectory();
        ServiceRecord record = record("knowledge", "KnowledgeService", "http://localhost:8081/soap/knowledge");

        assertTrue(directory.publish(record));
        assertTrue(directory.publish(record));
        assertEquals(1, directory.find("").size());

        ServiceRecord returned = directory.get("knowledge");
        returned.setEndpointUrl("https://attacker.example/");
        assertEquals("http://localhost:8081/soap/knowledge", directory.get("knowledge").getEndpointUrl());
        assertFalse(directory.publish(record("knowledge", "OtherService", "http://localhost:8081/soap/other")));
    }

    @Test
    void searchesCaseInsensitivelyAndReturnsEmptyForUnknownKey() {
        ServiceDirectory directory = new ServiceDirectory();
        directory.publish(record("profile", "ProfileService", "http://localhost/soap/profile"));

        assertEquals("profile", directory.find("PROFILESERVICE").getFirst().getServiceKey());
        assertTrue(directory.find("absent").isEmpty());
        assertNull(directory.get("absent"));
        assertNull(directory.get(null));
    }

    @Test
    void rejectsIncompleteRecordsAndNonHttpEndpoints() {
        ServiceDirectory directory = new ServiceDirectory();

        assertFalse(directory.publish(new ServiceRecord()));
        assertFalse(directory.publish(record("file-link", "UnsafeService", "file:///etc/passwd")));
        assertTrue(directory.find("").isEmpty());
    }

    @Test
    void capsTheNumberOfPublishedServiceRecords() {
        ServiceDirectory directory = new ServiceDirectory();
        for (int index = 0; index < ServiceDirectory.MAX_RECORDS; index++) {
            assertTrue(directory.publish(record("service-" + index, "Service" + index,
                    "http://localhost:8081/soap/service-" + index)));
        }

        assertFalse(directory.publish(record("overflow", "OverflowService", "http://localhost:8081/soap/overflow")));
    }

    private static ServiceRecord record(String key, String name, String endpoint) {
        ServiceRecord record = new ServiceRecord();
        record.setServiceKey(key);
        record.setServiceName(name);
        record.setOrganizationKey("pagepilot");
        record.setWsdlUrl(endpoint + ".wsdl");
        record.setEndpointUrl(endpoint);
        record.setBindingName("Binding");
        return record;
    }
}
