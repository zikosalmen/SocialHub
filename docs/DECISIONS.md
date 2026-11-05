# Décisions d’architecture

Journal ADR court de PagePilot. Les décisions d’implémentation pourront évoluer
après consultation des supports du cours.

## ADR-001 — Java 25 et Spring Boot 3.5

- **État :** retenu pour le socle de départ.
- **Contexte :** Java 25 est installé sur la machine. Spring-WS 4.1 est construit
  sur Spring Framework 6.x; Spring Boot 3.5.16 prend en charge Java 25 et
  aligne sa famille sur Spring-WS 4.1.x.
- **Décision :** Java 25, Maven et Spring Boot 3.5.16. Conserver versions et
  exigences de build dans la racine du réacteur.
- **Conséquence :** Spring Boot 4.x reste une option à réévaluer seulement si
  l’ensemble Spring-WS/JAX-WS requis est validé par un build.
- **Sources :** [Boot 3.5 requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html),
  [Boot 3.5 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.5-Release-Notes),
  [Spring-WS 4.1](https://docs.spring.io/spring-ws/docs/4.1.4/reference/html/).

## ADR-002 — REST à la frontière Meta, XML/SOAP dans le cœur SOA

- **État :** retenu.
- **Contexte :** les webhooks Meta et Graph API échangent JSON/HTTP; le cours
  demande de démontrer XML, XSD, XPath, XSLT, SOAP, WSDL, JAXB et JAX-WS.
- **Décision :** un adaptateur transforme les événements JSON en XML canonique
  validé; le gateway expose REST/JSON au navigateur; les services métier et
  l’API B2B exposent des contrats SOAP. WSDL/XSD sont versionnés.
- **Conséquence :** les frontières de transformation sont explicites et
  vérifiables. Le navigateur n’est pas couplé à SOAP.

## ADR-003 — Spring-WS pour les endpoints, wsimport pour les clients

- **État :** retenu et vérifié en phase 3.
- **Décision :** Spring-WS contract-first expose les endpoints SOAP; le plugin
  Metro Jakarta XML Web Services génère les clients JAX-WS depuis les WSDL.
  JAXB est utilisé pour les contrats XML. Les services Profile, PageConnection,
  Knowledge, Conversation et Content ainsi que le registre publient leurs
  WSDL sous `/soap/*.wsdl`.
- **Conséquence :** les clients `api-gateway` découvrent KnowledgeService dans
  le registre, vérifient son hôte autorisé puis pointent le stub généré vers
  l’endpoint publié. Aucun contrat n’est généré à partir d’une implémentation
  Java.
- **Sources :** [Spring-WS contract-first](https://docs.spring.io/spring-ws/docs/4.1.4/reference/html/),
  [Metro wsimport Maven plugin](https://eclipse-ee4j.github.io/metro-jax-ws/jaxws-maven-plugin/).

## ADR-004 — Registre UDDI-like interne

- **État :** implémenté en phase 3.
- **Décision :** créer un petit service SOAP avec publication, recherche et
  détails de service. Il reprend les pages blanches/jaunes/vertes comme modèle;
  le projet ne prétendra pas être une implémentation complète et certifiée de
  la spécification UDDI. Les services métier s’y publient au démarrage et le
  gateway résout l’endpoint au lieu d’en coder un fixe.
- **Conséquence :** les enregistrements sont gardés en mémoire et disparaissent
  au redémarrage du registre; la limite actuelle est de 1 000 fiches. Le
  registre reste un composant de démonstration interne; PostgreSQL pourra
  apporter la persistance avec la phase de données.
  L’adoption de jUDDI pourra être réévaluée si le cours exige une conformité
  complète au standard.

## ADR-005 — Valeur initiale de la version Graph API

- **État :** retenu, à revérifier avant l’intégration Meta.
- **Décision :** centraliser la version sous META_GRAPH_VERSION; la valeur
  initiale est v27.0 au 2026-11-05. Elle ne sera pas répétée dans le code.
- **Contexte :** le prompt source indiquait v26.0, alors que le flux officiel de
  Meta annonce maintenant la version v27.0.
- **Source :** [Meta for Developers — Developer News](https://developers.meta.com/resources/blog/).

## ADR-006 — Projet sans supports de cours au démarrage

- **État :** provisoire.
- **Contexte :** les PDF décrits dans le prompt ne sont pas présents dans
  docs/cours/.
- **Décision :** avancer le cadrage à partir du prompt et marquer
  docs/MAPPING_COURS.md comme provisoire.
- **Conséquence :** les exemples XML, le TP1 et les critères pédagogiques devront
  être corrigés lorsque les supports seront fournis.

## ADR-007 — Contrats XML versionnés et traitement durci

- **État :** retenu et implémenté en phase 2.
- **Décision :** garder les XSD, WSDL, exemples XML et XSLT dans `contracts/`.
  Valider les catalogues avant toute recherche ou transformation; fournir une
  API d’objets via JAXB uniquement après validation.
- **Conséquence :** le traitement XML rejette les DTD et entités externes,
  borne les entrées à 1 Mo et leur profondeur à 64 niveaux. Les requêtes XPath
  passent leurs critères comme variables, et le moteur XSLT interdit les
  accès externes.

## ADR-008 — Le module XML reprend le TP1 avant la génération des stubs

- **État :** implémenté pour la phase 2.
- **Décision :** livrer validation XSD et XPath dans `xml-core` comme exercice
  directement exécutable; XSLT et JAXB complètent cette démonstration. La
  génération des clients JAX-WS reste dans la phase SOAP suivante.
- **Conséquence :** les technologies du cours sont visibles par étapes et
  testées sans confondre les endpoints Spring-WS avec les clients Metro.

## ADR-009 — Enregistrements et endpoints du registre

- **État :** retenu et implémenté en phase 3.
- **Décision :** chaque service possède une clé stable, un nom, une organisation,
  une URL WSDL, une URL d’endpoint et un nom de binding. La publication est
  idempotente pour une même fiche; une fiche invalide ou une URL hors HTTP(S)
  est refusée.
- **Conséquence :** les appels découverts valident l’origine exacte (schéma,
  hôte et port), le chemin SOAP attendu, et rejettent identifiants, query et
  fragment. Une fiche ne peut donc pas détourner le client vers un autre service
  accessible sur le même hôte.

## ADR-010 — Tests SOAP compatibles avec l’environnement Windows local

- **État :** retenu provisoirement pour le développement sur cette machine.
- **Contexte :** le JDK 25 installé échoue à créer le canal loopback que le
  sélecteur NIO de Tomcat ouvre au démarrage; cela empêche un serveur HTTP de
  test, indépendamment des endpoints SOAP.
- **Décision :** tester chaque endpoint avec `MockWebServiceClient`, les clients
  Metro en vérifiant l’adresse dynamique, et le parcours de découverte avec
  les handlers réels raccordés par un adaptateur en mémoire. Le test de TCP réel
  reste à exécuter sur un environnement Java qui accepte le loopback.
- **Conséquence :** le comportement SOAP et la résolution des fiches sont
  couverts localement, mais la connexion interprocessus réelle n’est pas
  certifiée par ce poste.

## ADR-011 — Limite d’entrée XML SOAP

- **État :** implémenté en phase 3.
- **Contexte :** SAAJ analyse le corps XML avant l’intercepteur de validation
  XSD; la limite déjà appliquée par `xml-core` ne protégeait donc pas les
  endpoints SOAP.
- **Décision :** un filtre partagé refuse les corps SOAP supérieurs à 1 MiB
  avant SAAJ et refuse les requêtes compressées non prises en charge. Les
  payloads conformes sont ensuite validés avec le XSD métier.
- **Conséquence :** la limite protège les deux applications SOAP de gros corps
  XML, avec au plus 1 MiB en mémoire par requête traitée.

## ADR-012 — Écoute locale du registre et des services SOAP

- **État :** implémenté en phase 3.
- **Contexte :** le registre accepte les publications de service sans
  authentification, car les contrôles d’identité du gateway arrivent en phase 4.
- **Décision :** les applications du registre et des services SOAP écoutent
  sur `127.0.0.1` par défaut. `SERVER_ADDRESS` permet d’indiquer une interface
  dans un réseau de démonstration isolé.
- **Conséquence :** la démonstration locale reste directement accessible; une
  exposition réseau exige des contrôles d’accès et des règles de réseau privés.

## ADR-013 — Sessions navigateur avec cookies et jetons rotatifs

- **État :** implémenté en phase 4.
- **Décision :** bcrypt protège les mots de passe; l'API utilise un jeton d'accès
  JWT de 15 minutes et un jeton de renouvellement opaque à usage unique, stocké
  sous forme de hash. L'accès et le renouvellement sont des cookies
  `HttpOnly; Secure; SameSite=Strict`. Les appels navigateur modifiant des données
  doivent aussi envoyer la valeur du cookie CSRF `XSRF-TOKEN` en `X-XSRF-TOKEN`.
- **Conséquence :** aucun jeton n'est renvoyé dans le corps de connexion. La
  réutilisation d'un ancien jeton révoque toute la famille. Le profil local
  utilise une clé JWT aléatoire; les sessions expirent après un redémarrage.
  Les échecs déclenchent un délai progressif, mais un mot de passe correct reste
  accepté pendant le délai pour éviter le blocage de compte par un tiers. TOTP
  et limitation distribuée sont reportés.

## ADR-014 — H2 local et PostgreSQL pour les données du gateway

- **État :** implémenté en phase 4.
- **Décision :** Flyway définit les tables d'identité, d'appartenance, d'onboarding,
  de catalogue et d'historique. H2 en mémoire sert aux développements et tests;
  le profil `postgres` requiert PostgreSQL.
- **Conséquence :** les données H2 ne persistent pas après l'arrêt. Une
  installation PostgreSQL doit fournir ses identifiants, la clé JWT Base64 et
  l'accès SMTP par variables d'environnement.

## ADR-015 — Import produit borné et normalisé en XML

- **État :** implémenté en phase 4.
- **Décision :** CSV/XLSX, XML, API REST et bases PostgreSQL/MySQL produisent les
  mêmes objets produits avant sérialisation dans le catalogue XML contractuel.
  Les fichiers et réponses externes ont des limites de taille et de lignes. Le
  XML reste durci contre XXE; l'API REST impose HTTPS/443, DNS public épinglé,
  absence de redirection et réponse JSON limitée.
- **Conséquence :** un XSD fourni doit valider la structure canonique PagePilot
  avant le contrôle du XSD interne. Un XML d'une structure métier différente
  nécessite un mapping explicite qui n'est pas encore disponible.

## ADR-016 — Accès aux bases client autorisé par configuration opérateur

- **État :** implémenté en phase 4.
- **Décision :** refuser l'import DB tant que les hôtes/ports et noms de
  relations ne figurent pas dans `PAGEPILOT_DATABASE_ALLOWED_HOSTS` et
  `PAGEPILOT_DATABASE_ALLOWED_RELATIONS`. Les colonnes sont identifiées via les
  métadonnées; la requête est construite par le serveur, limitée et exécutée dans
  une transaction en lecture seule avec TLS vérifié.
- **Conséquence :** les credentials fournis sont utilisés pour un import et ne
  sont pas conservés. Un compte client dédié et strictement en lecture seule est
  requis; le connecteur n'exécute jamais de SQL fourni par le navigateur.

## ADR-017 — En-têtes de proxy non fiables par défaut

- **État :** retenu en phase 4.
- **Décision :** le gateway n'interprète pas les en-têtes `Forwarded` et
  `X-Forwarded-*` par défaut. La boîte email de développement vérifie l'adresse
  distante de la connexion loopback.
- **Conséquence :** un reverse proxy de production doit retirer les en-têtes
  fournis par le client et appliquer une configuration explicite de proxy de
  confiance avant de transmettre une adresse client.

## ADR-018 — Adaptateur Meta isolé et événements durables

- **État :** implémenté pour la phase 5; validation sur une vraie Page en attente.
- **Contexte :** Graph API et les webhooks Meta parlent REST/JSON. Le cœur
  PagePilot doit garder des contrats XML/SOAP et les webhooks doivent recevoir
  une réponse rapide sans perdre les événements pendant un redémarrage.
- **Décision :** le gateway échange le code OAuth côté serveur, échange le
  jeton utilisateur court contre un jeton longue durée, puis récupère les Pages
  autorisées. Le state OAuth à usage unique est conservé sous forme de hash;
  les jetons sont chiffrés AES-256-GCM. Le webhook vérifie
  `X-Hub-Signature-256` sur les octets bruts, chiffre le corps en attente,
  l'enregistre puis répond. Un worker reprend la livraison, normalise les
  messages et commentaires en XML `urn:pagepilot:messages:v1`, valide le XSD et
  déduplique l'événement. Les réponses Messenger vérifient la fenêtre standard
  de 24 heures avant l'appel Graph.
- **Conséquence :** le mock local exerce l'échange OAuth, les Pages, la
  publication, les réponses et les webhooks signés. Les valeurs par défaut de
  production n'incluent aucun secret. L'expiration/révocation exige encore une
  reconnexion guidée dans l'interface; la version et les permissions doivent
  être revalidées avec une vraie application Meta avant la revue.
- **Sources :** [Meta Facebook API — workspace Postman](https://www.postman.com/meta/facebook/documentation/r56bjfd/facebook-api),
  [Meta Messenger Platform API — workspace Postman](https://www.postman.com/meta/messenger-platform-api/documentation/iyp204x/messenger-platform-api),
  [Meta Facebook Login — long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived/).

## ADR-019 — Moteur IA ancré dans le catalogue XML (RAG XPath, garde-fous et escalade humaine)

- **État :** implémenté en phase 6.
- **Contexte :** l'IA ne doit jamais halluciner de prix, de stock ou de produits,
  et les messages des clients ainsi que le catalogue doivent être traités comme des
  données non fiables pour éviter les injections de prompt.
- **Décision :** le moteur IA (`GroundedAiEngine`) interroge le catalogue XML du
  tenant via des variables XPath sécurisées (sans concaténation dynamique de code
  XPath). Si aucune preuve n'est trouvée dans le catalogue, ou si une tentative
  d'injection ou une réclamation client est détectée, le moteur déclenche une
  escalade humaine (`HUMAN_HANDOFF`) avec un message adapté à la langue (FR, EN, AR).
  Toute réponse de l'IA fait l'objet d'un contrôle de confiance (seuil minimum 0.65)
  et vérifie que les identifiants de produits cités font strictement partie des
  preuves fournies par le catalogue.
- **Conséquence :** le système garantit l'absence d'hallucination commerciale et
  résiste aux attaques d'injection de prompt.

## ADR-020 — Fournisseurs IA découplés et mode démo déterministe hors ligne

- **État :** implémenté en phase 6.
- **Contexte :** les tests automatisés et la soutenance de projet doivent pouvoir
  s'exécuter localement sans dépendre d'une clé d'API tierce payante ou de quotas réseau.
- **Décision :** introduire l'interface `AiProvider` avec deux implémentations :
  1. `DemoAiProvider` : fournisseur déterministe local, ancré dans le catalogue,
     prenant en charge le français, l'anglais et l'arabe, ainsi que la génération
     de 1 à 5 variantes de posts et le calcul simulé de jetons.
  2. `OpenAiCompatibleProvider` : client HTTP universel (OpenAI, Gemini via endpoint
     OpenAI, Ollama, Groq, vLLM) imposant le mode JSON (`response_format: json_object`),
     avec masquage strict des clés secrètes dans les journaux d'erreurs.
  `AiProviderFactory` bascule automatiquement sur `DemoAiProvider` en l'absence de clé
  ou en environnement local.
- **Conséquence :** le projet est 100% exécutable et testable en mode autonome sans
  frais ni dépendance externe.
