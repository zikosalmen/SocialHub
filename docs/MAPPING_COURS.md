# Mapping du cours SOA vers PagePilot

**État : provisoire — 2026-11-05.** Les fichiers du cours n’étaient pas
disponibles au début du projet. Ce tableau reprend les notions et applications
mentionnées dans le prompt de projet; il ne prétend pas résumer les PDF. Il devra
être corrigé après lecture de TechXML, XML, XSD, XPath/XQuery, XSL, CHapSOAP,
semaine5JaxB et du TP1.

| Notion à vérifier dans le cours | Application prévue dans PagePilot | Emplacement prévu |
|---|---|---|
| XML et namespaces | Catalogue produits, profils, messages et opérations canoniques avec namespaces versionnés | `contracts/src/main/resources/examples/`, `contracts/src/main/resources/xsd/` |
| XSD | Schémas du catalogue, du profil, des messages et des opérations; validation du catalogue avant XPath, XSLT ou JAXB | `contracts/src/main/resources/xsd/`, `modules/xml-core/` |
| XPath | Filtrage paramétré par catégorie, prix maximal et stock; les valeurs utilisateur sont des variables XPath | `modules/xml-core/CatalogueXmlProcessor.java` |
| XSLT | Transformation du catalogue validé en texte et structure d’aperçu HTML | `contracts/src/main/resources/xslt/catalogue-render.xsl`, `modules/xml-core/CatalogueRenderer.java` |
| SOAP / WSDL | Six contrats document/literal : profil, connexion Page, connaissance, conversation, contenu et registre; endpoints Spring-WS avec validation XSD | `contracts/src/main/resources/wsdl/`, `soap-services/`, `registry-uddi/` |
| JAX-WS / wsimport | Génération Maven des types contrat et des stubs Metro; le gateway découvre KnowledgeService dans le registre et utilise l’endpoint publié | `api-gateway/`, `soap-services/pom.xml`, `registry-uddi/pom.xml` |
| JAXB | Liaison du catalogue validé entre XML et classes Java; lecture via StAX durci | `modules/xml-core/src/main/java/tn/pagepilot/xmlcore/model/`, `JaxbCatalogueCodec.java` |
| UDDI | Registre SOAP UDDI-like avec publication, recherche, détail WSDL/endpoint/binding et auto-inscription des cinq services métiers | `registry-uddi/`, `soap-services/src/main/java/tn/pagepilot/soap/registration/` |
| Maven | Réacteur multi-modules; validation, build, génération de clients et démonstration exécutable du TP1 | pom.xml, modules/ |
| Sécurité XML | DTD et entités externes désactivées, limite XML à 1 Mo, profondeur à 64 et validation XSD; SOAP limité à 1 Mo avant l’analyse SAAJ | `modules/xml-core/src/main/java/tn/pagepilot/xmlcore/XmlSecurity.java`, `soap-support/`, tests XXE et dépassement |

## Démonstration TP1 prévue

Le module `xml-core` exécute les deux opérations de base du TP1 sur des données PagePilot :

1. Valider un catalogue XML valide et refuser un document qui viole le XSD.
2. Interroger le catalogue par XPath pour trouver les produits correspondant à
   une catégorie, un prix maximum et un niveau de stock.

XSLT et JAXB complètent la démonstration. Les contrats XSD sont compilés, les
six WSDL sont contrôlés, et Metro `wsimport` génère des types et clients dans la
phase 3. Le contenu pédagogique exact reste à aligner quand le PDF sera
disponible. Les endpoints SOAP passent des tests de payload par Spring-WS; le
parcours du gateway est vérifié avec un adaptateur en mémoire car le sélecteur
TCP local de ce JDK Windows ne démarre pas.
