# Architecture PagePilot

**Statut :** le socle des phases 1–3 est implémenté. Le mapping pédagogique reste
provisoire faute de PDF de cours; les intégrations produit des phases suivantes
restent à construire.

## Principe

Meta expose Graph API et les webhooks en REST/JSON. L’adaptateur Meta reste donc
REST/JSON à la frontière. Il vérifie l’authenticité de chaque webhook, enregistre
l’événement de façon idempotente, le convertit vers un message XML canonique,
puis le valide avec un XSD avant traitement métier.

Le navigateur appelle le REST BFF. Le gateway découvre les endpoints SOAP dans
le registre et utilise des clients Java générés depuis les WSDL. Les services
métier internes et l’API partenaire utilisent des contrats SOAP contract-first.
Les XSD et WSDL versionnés sont conservés dans le module contracts.

~~~mermaid
flowchart LR
    UI["Next.js<br/>FR · EN · AR · RTL"] <-->|"REST / JSON"| GW["API Gateway<br/>auth · tenants · BFF"]
    META["Meta Graph API<br/>REST / JSON"] --> AD["Adaptateur Meta<br/>signature · idempotence"]
    MOCK["Mock Meta"] <-->|"scénarios locaux"| AD
    AD --> XML["XML canonique<br/>XSD · XPath · XSLT · JAXB"]
    XML --> INBOX["Événements stockés<br/>traitement asynchrone"]
    GW --> REG["Registre SOAP<br/>UDDI-like"]
    REG -->|"endpoint et WSDL"| GW
    GW -->|"clients JAX-WS générés par wsimport"| SOAP["Services SOAP<br/>Profile · PageConnection<br/>Knowledge · Conversation · Content"]
    INBOX --> SOAP
    SOAP --> AI["AI Engine<br/>catalogue + règles du tenant"]
    SOAP --> DB[("PostgreSQL<br/>tenant_id · Flyway")]
    SRC["Excel/CSV · DB · API · XML"] --> GW
    SRC --> XML
    SOAP --> PARTNER["Partenaire B2B<br/>SOAP + WS-Security"]
~~~

## Modules et responsabilités

| Module | Responsabilité |
|---|---|
| contracts/ | Namespaces, XSD, WSDL, exemples et feuilles XSLT versionnés |
| modules/xml-core/ | Validation XSD, XPath, transformation XSLT, JAXB et démonstration TP1 |
| soap-support/ | Limitation commune de la taille des requêtes SOAP avant analyse XML |
| soap-services/ | Services SOAP contract-first de profil, connexion Page, knowledge, conversation et contenu |
| registry-uddi/ | Publication, recherche et détails de services/organisations/endpoints |
| ai-engine/ | Abstraction fournisseur IA, construction de contexte produit, garde-fous et métriques |
| api-gateway/ | API REST, auth, webhooks Meta, connecteurs, clients SOAP générés |
| mock-meta/ | Faux endpoints et événements pour la démonstration sans accès de production Meta |
| web/ | Interface Next.js responsive, multilingue et accessible |
| deploy/ | Configuration locale et conteneurs quand le socle sera prêt |

Les modules Maven restent séparés par responsabilité. Le déploiement initial
peut regrouper les endpoints SOAP métier dans un processus afin de garder une
exploitation simple, tout en gardant le registre, le gateway et le client web
distincts. Cette séparation est maintenant appliquée par `registry-uddi`,
`soap-services` et `api-gateway`.

## Services SOAP livrés en phase 3

Le registre écoute sur le port 8082 (`/soap/registry`) et les services métiers
partagent le port 8081 (`/soap/profile`, `/soap/page-connection`,
`/soap/knowledge`, `/soap/conversation`, `/soap/content`). Les WSDL sont publiés
sur les mêmes chemins avec le suffixe `.wsdl`; les XSD publics sont servis sous
`/xsd/`. Les cinq services s’enregistrent auprès du registre au démarrage.
Le client du gateway découvre `KnowledgeService`, récupère son endpoint détaillé
et vérifie son hôte avec la liste autorisée avant de créer le stub Metro.

Les données de catalogue, le profil et les brouillons sont des exemples de
démonstration; la connexion Facebook répond `simulated`. Les appels Meta,
l’authentification, le stockage persistant et la génération IA ne sont pas
encore implémentés.

## Données et flux

- PostgreSQL avec tenant_id obligatoire sur les données métier et migrations
  Flyway; les requêtes doivent être bornées au tenant autorisé.
- Le catalogue est normalisé et validé par XSD. XPath récupère les faits utiles
  avant qu’ils soient transmis au fournisseur IA comme contexte non fiable.
- L’IA ne publie pas directement : réponses ou posts suivent les règles
  d’approbation configurées; une information introuvable déclenche une
  proposition de transfert humain.
- Les webhooks sont vérifiés sur leur corps brut, dédupliqués, persistés puis
  traités en arrière-plan; la réponse HTTP au fournisseur reste rapide.
- Les connecteurs de base de données utilisent un compte en lecture seule,
  requêtes prédéfinies, liste blanche et délai maximum. Les URL REST importées
  sont soumises à une protection SSRF.
- Les secrets Meta et IA restent côté serveur, chiffrés au repos et absents des
  journaux et des réponses au navigateur.

## Sécurité XML et SOAP

Les parseurs désactivent DTD et entités externes. Taille, profondeur et
ressources XSLT sont limitées; la validation XSD précède l’accès métier. Les
opérations SOAP partenaires utilisent TLS et WS-Security, avec des contrôles de
débit et une authentification par partenaire. Les choix cryptographiques et la
configuration exacte seront implémentés et revus dans les phases de sécurité.

## Compatibilité observée au démarrage

- Spring Boot 3.5.16 : JDK 17 minimum, compatibilité jusqu’à Java 25.
- Spring-WS 4.1.x : JDK 17 minimum et Spring Framework 6.x; Spring Boot 3.5
  intègre Spring-WS 4.1.x.
- Choix de départ : Java 25 et Spring Boot 3.5.16. La branche Boot 4 n’est pas
  retenue tant que la compatibilité complète avec Spring-WS et le client JAX-WS
  n’est pas prouvée par un build contractuel.
- Graph API version configurable; v27.0 est la valeur de départ observée le
  2026-11-05 et devra être revérifiée avant la phase Meta.

## Documentation technique consultée

- [Spring Boot 3.5 — System Requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html)
- [Spring Boot 3.5 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.5-Release-Notes)
- [Spring Web Services 4.1 Reference](https://docs.spring.io/spring-ws/docs/4.1.4/reference/html/)
- [Jakarta XML Web Services / Metro](https://eclipse-ee4j.github.io/metro-jax-ws/)
- [Metro JAX-WS Maven Plugin](https://eclipse-ee4j.github.io/metro-jax-ws/jaxws-maven-plugin/)
- [Maven Wrapper](https://maven.apache.org/tools/mavenwrapper.html)
- [Meta for Developers — Graph API releases](https://developers.meta.com/resources/blog/)
