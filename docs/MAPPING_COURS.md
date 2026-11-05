# Mapping du cours SOA vers PagePilot

**État : provisoire — 2026-11-05.** Les fichiers du cours n’étaient pas
disponibles au début du projet. Ce tableau reprend les notions et applications
mentionnées dans le prompt de projet; il ne prétend pas résumer les PDF. Il devra
être corrigé après lecture de TechXML, XML, XSD, XPath/XQuery, XSL, CHapSOAP,
semaine5JaxB et du TP1.

| Notion à vérifier dans le cours | Application prévue dans PagePilot | Emplacement prévu |
|---|---|---|
| XML et namespaces | Représentation canonique des catalogues, profils, événements et contenus échangés entre services | contracts/, modules/xml-core/ |
| XSD | Validation des messages métier et du catalogue importé avant traitement | contracts/xsd/, modules/xml-core/ |
| XPath / XQuery | Filtrage du catalogue (prix, stock, catégorie, promotion) pour retrouver les éléments qui justifient une réponse IA | modules/xml-core/, ai-engine/ |
| XSLT | Transformation des données validées en rendus de posts, rapports et messages formatés | contracts/xslt/, modules/xml-core/ |
| SOAP / WSDL | Contrats d’interopérabilité des services métier et d’une API B2B | contracts/wsdl/, soap-services/ |
| JAX-WS / wsimport | Génération Maven de clients Java à partir des WSDL; appels du gateway vers les services SOAP | api-gateway/ |
| JAXB | Liaison contrôlée entre objets Java et XML contractuel | modules/xml-core/, clients SOAP |
| UDDI | Registre de démonstration avec publication, recherche et détails d’organisation/service/binding | registry-uddi/ |
| Maven | Réacteur multi-modules; validation, build, génération de clients et démonstration exécutable du TP1 | pom.xml, modules/ |
| Sécurité XML | Désactivation DTD/entités externes, limites de taille et validation avant parsing métier | modules/xml-core/, tests de sécurité |

## Démonstration TP1 prévue

Le module xml-core exécutera deux opérations sur des données PagePilot :

1. Valider un catalogue XML valide et refuser un document qui viole le XSD.
2. Interroger le catalogue par XPath pour trouver les produits correspondant à
   une catégorie, une fourchette de prix et un niveau de stock.

Les cas XSLT et JAXB seront ajoutés au même module comme extensions de la
démonstration, sans remplacer les deux exercices du TP1. Le comportement exact
sera aligné sur le TP fourni lorsqu’il sera disponible.
