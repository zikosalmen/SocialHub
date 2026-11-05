package tn.pagepilot.gateway.service;

import tn.pagepilot.gateway.knowledge.generated.KnowledgePortType;
import tn.pagepilot.gateway.registry.generated.RegistryPortType;

public interface SoapClientFactory {
    RegistryPortType registry(String endpointUrl);

    KnowledgePortType knowledge(String endpointUrl);
}
