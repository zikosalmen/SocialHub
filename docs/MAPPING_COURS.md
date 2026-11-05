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
| SOAP / WSDL | Six contrats document/literal : profil, connexion Page, connaissance, conversation, contenu et registre | `contracts/src/main/resources/wsdl/` |
| JAX-WS / wsimport | Génération Maven de clients Java et appels découverts du gateway : prévu en phase 3 | `api-gateway/` |
| JAXB | Liaison du catalogue validé entre XML et classes Java; lecture via StAX durci | `modules/xml-core/src/main/java/tn/pagepilot/xmlcore/model/`, `JaxbCatalogueCodec.java` |
| UDDI | Registre de démonstration avec publication, recherche et détails d’organisation/service/binding | registry-uddi/ |
| Maven | Réacteur multi-modules; validation, build, génération de clients et démonstration exécutable du TP1 | pom.xml, modules/ |
| Sécurité XML | DTD et entités externes désactivées, limites de taille/profondeur et validation XSD avant traitement métier | `modules/xml-core/src/main/java/tn/pagepilot/xmlcore/XmlSecurity.java`, tests de régression XXE |

## Démonstration TP1 prévue

Le module `xml-core` exécute les deux opérations de base du TP1 sur des données PagePilot :

1. Valider un catalogue XML valide et refuser un document qui viole le XSD.
2. Interroger le catalogue par XPath pour trouver les produits correspondant à
   une catégorie, un prix maximum et un niveau de stock.

XSLT et JAXB complètent la démonstration. Les contrats XSD sont compilés et les
six WSDL sont contrôlés comme ressources XML avec un service/port déclaré. La
compilation complète des WSDL par wsimport est prévue en phase 3. Le contenu
pédagogique exact reste à aligner quand le PDF sera disponible.
