# Architecture PagePilot

**Statut :** les phases 1–4 sont implémentées : contrats XML, services SOAP,
registre, gateway sécurisé, onboarding multi-tenant et imports de catalogue.
Le mapping pédagogique reste provisoire faute de PDF de cours; les intégrations
Meta, IA, interface web et synchronisation planifiée restent à construire.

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

Le profil, les brouillons et les réponses métier SOAP restent des exemples de
démonstration; la connexion Facebook répond `simulated`. Le gateway Phase 4
fournit les comptes, les sessions et les catalogues persistants par tenant. Les
appels Meta, l'authentification de pages, les webhooks et la génération IA ne
sont pas encore implémentés.

## Gateway, identité et catalogues de la phase 4

- Les comptes sont créés avec un lien de vérification à usage unique; les mots
  de passe sont stockés avec BCrypt. Le gateway émet un cookie d'accès JWT de
  courte durée et un cookie de rafraîchissement opaque, à rotation unique et
  stocké sous forme de hash. La réutilisation d'un ancien jeton révoque sa
  famille. Les cookies sont `HttpOnly`, `Secure`, `SameSite=Strict`; les écritures
  navigateur requièrent le cookie CSRF non-HttpOnly et son en-tête miroir.
- Les échecs répétés de connexion appliquent un délai progressif. Un mot de passe
  correct reste accepté pendant ce délai pour qu'un tiers ne puisse pas bloquer
  le titulaire du compte en envoyant de faux mots de passe.
- L'accès de chaque requête résout le tenant et le rôle depuis le JWT validé,
  puis vérifie l'appartenance active dans PostgreSQL. Les écritures catalogue et
  onboarding exigent `OWNER` ou `ADMIN`; toute lecture est filtrée par tenant.
- Les paramètres d'onboarding et le catalogue canonique sont persistés avec leur
  `tenant_id`. L'historique d'import enregistre succès/échec et les nombres de
  produits ajoutés, modifiés et retirés, sans garder les secrets ni les détails
  de l'erreur.
- Les sources CSV/XLSX sont limitées à 10 Mo, 10 000 lignes et 50 colonnes;
  l'import XLSX applique aussi les limites anti-zip-bomb de POI. Le connecteur
  XML limite XML/XSD à 1 Mo, désactive DTD/entités externes, valide avec le XSD
  fourni s'il est présent, puis impose le format canonique PagePilot.
- Les URL REST acceptent HTTPS/443 seulement, refusent les adresses non publiques,
  épinglent les IP résolues au connecteur et ne suivent pas les redirections. La
  réponse est limitée à 1 Mo et 10 000 produits.
- Les imports PostgreSQL/MySQL sont désactivés tant que l'opérateur n'a pas
  configuré `PAGEPILOT_DATABASE_ALLOWED_HOSTS` et
  `PAGEPILOT_DATABASE_ALLOWED_RELATIONS`. Seuls ces hôtes et relations sont
  accessibles; le code construit une requête `SELECT` depuis les métadonnées,
  active une transaction en lecture seule et pose un timeout. Aucun SQL libre
  n'est accepté.
- En profil `local`, H2 est éphémère et les liens email sont consultables par
  loopback uniquement; la clé JWT locale est aléatoire et invalide les sessions
  au redémarrage. En profil `postgres`, la clé JWT, PostgreSQL et SMTP doivent
  être configurés par l'environnement.
- Le gateway ignore les en-têtes d'adresse proxy par défaut. Un déploiement
  derrière reverse proxy doit retirer les en-têtes `Forwarded` fournis par les
  clients avant toute configuration d'un proxy de confiance.

Les tests du gateway couvrent la rotation des sessions, l'isolation tenant,
CSRF/CORS, les rôles, les refus XXE/SSRF et les imports de fichiers. TOTP,
limitation distribuée des requêtes, profils de connecteurs persistés et
synchronisation planifiée restent à réaliser.

## Données et flux

- PostgreSQL avec `tenant_id` sur les données utilisateur/tenant et migrations
  Flyway; les lectures du gateway sont bornées au tenant autorisé. H2 sert
  uniquement au développement local.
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
- Les connecteurs n'enregistrent pas les secrets de base de données ou d'API.
  Les secrets Meta/IA seront introduits avec leurs intégrations; ils devront
  être protégés au repos et absents des journaux et réponses navigateur.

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
