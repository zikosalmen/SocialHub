
# 🚀 Démarrage Rapide (1-Clic)

Pour lancer **tous les services en même temps** sans conflit de port :

```cmd
demarrer.bat
```
*(ou faites un **double-clic** sur le fichier `demarrer.bat` dans l'explorateur Windows, ou tapez `.\demarrer.ps1` dans PowerShell).*

Ce script s'occupe de tout automatiquement :
1. Libère les ports 8080, 8090 et 3000 s'ils sont déjà occupés.
2. Démarre l'API Gateway Spring Boot (port 8080 avec Java 25).
3. Démarre le Simulateur Meta Graph (port 8090 avec Java 25).
4. Démarre le Frontend React Vite (port 3000).

Pour tout arrêter proprement :
```cmd
arreter.bat
```

---

# PagePilot SOA — Architecture REST & Échange XML

PagePilot est une plateforme SaaS de gestion de Pages Facebook augmentée par IA, développée dans le cadre du cours d'**Architecture Orientée Services (SOA)**.

Le projet a été modernisé vers une architecture **SOA RESTful** avec **échange de données XML**, **validation stricte par schémas XSD (W3C)**, un moteur **IA Groundé sur catalogue (RAG XPath)**, des connecteurs vers des bases de données externes (**MongoDB**, **Supabase**, **SQL**) et fichiers (**Excel / CSV**), ainsi qu'un frontend moderne sous **React 19 + Vite JS**.

---

## 1. Architecture du Système

```
                             +-------------------------------+
                             |    Frontend Web Moderne       |
                             |      (React 19 + Vite)        |
                             |     http://localhost:3000     |
                             +---------------+---------------+
                                             |
                                  HTTP REST  |  XML / JSON
                                             v
                             +-------------------------------+
                             |       Backend REST SOA        |
                             |         (Spring Boot)         |
                             |     http://localhost:8080     |
                             +---------------+---------------+
                                             |
       +--------------------+----------------+--------------------+--------------------+
       |                    |                |                    |                    |
       v                    v                v                    v                    v
+--------------+   +-----------------+ +-----------+   +--------------------+  +---------------+
| Moteur XML   |   |   Moteur IA     | | Connecteurs   |   | Mock Meta Graph    |  | Bases Clients |
| catalogue.xsd|   |   Gemini/OpenAI | | Données       |   | v27.0 (Simulateur) |  | - MongoDB     |
| Anti-XXE     |   |   RAG XPath 1.0 | | Excel/CSV/XML |   | Webhook HMAC       |  | - Supabase    |
| Schema Valid |   |   Anti-Injection| | SQL & REST    |   | http://localhost:8090| - PostgreSQL |
+--------------+   +-----------------+ +-----------+   +--------------------+  +---------------+
```

---

## 2. Technologies Utilisées

* **Backend :** Java 25 LTS, Spring Boot 3.5.16, Spring Security 6 (JWT HS256, CSRF), Flyway V4
* **Échange de Données :** XML (`application/xml`), XML Schema (`catalogue.xsd`, `service-types.xsd`), XPath 1.0 paramétré
* **Sécurité XML :** Blindage OWASP (cap 1 Mo, DTD désactivé, protection XXE)
* **Bases de Données & Imports Externes :**
  * **Fichiers Excel (.xlsx, .xls) :** Apache POI 6.0.0 avec protection anti-bombe Zip (`ExcelSecurityLimits`)
  * **Fichiers CSV :** Apache Commons CSV avec encodage UTF-8 et limitation DoS
  * **Fichiers Dump SQL (.sql) :** Parseur de scripts SQL (`SqlDumpProductSource`), extraction des requêtes `INSERT INTO` (colonnes et valeurs) sans exécution SQL arbitraire
  * **Fichiers Export MongoDB (.json, .jsonl, .mongo) :** Parseur de dumps MongoDB (`MongoDumpProductSource`), support des formats tableau JSON et JSON Lines (mongoexport), déballage automatique des types étendus BSON (`$oid`, `$numberDecimal`, `$numberInt`)
  * **MongoDB Atlas (Cloud direct) :** Connecteur REST via MongoDB Atlas Data API avec mapping de champs et types étendus (`$oid`, `$numberDecimal`)
  * **Supabase (Cloud direct) :** Connecteur PostgREST avec authentification par clé API (`apikey` et `Bearer`)
  * **Bases SQL Serveur :** JDBC direct sécurisé SSL (PostgreSQL, MySQL) avec inspection dynamique des tables/colonnes
  * **APIs REST Externes :** Consommation d'endpoints JSON distants avec extraction par JSON Pointer
* **Intelligence Artificielle :** Google Gemini Flash (recommandé), OpenAI GPT-4o, ou Simulateur Démo local ; RAG déterministe sur catalogue XML (Zéro-Hallucination)
* **Frontend :** React 19, Vite JS, React Router 7, Axios, Lucide Icons, Glassmorphism UI, composant personnalisé `ModernSelect`
* **Intégration Réseaux Sociaux :** Meta Graph API v27.0, Webhooks signés HMAC-SHA256, tokens chiffrés AES-256-GCM

---

## 3. Gestion du Catalogue & Liaison de Données (Nouveautés)

Les clients peuvent alimenter leur catalogue de produits de 7 façons différentes :

### A. Fichiers Bureautiques (Excel `.xlsx`, `.xls` ou CSV)
* Glisser-déposer de fichiers de catalogue contenant les produits.
* **Colonnes obligatoires :** `id`, `name`, `category`, `price`, `currency`, `stock`.
* **Colonnes optionnelles :** `discountedPrice`, `description`, `url`.
* Prévisualisation instantanée (`/api/catalogues/preview/file`) avant injection définitive.
* Protection anti-DoS intégrée : maximum 10 000 lignes et 50 colonnes.

### B. Fichiers de Dump Base de Données SQL (`.sql`)
* Import direct d'un script d'exportation SQL contenant des requêtes `INSERT INTO table (colonnes...) VALUES (...)`.
* **Analyse syntaxique sécurisée :** Extraction automatique des colonnes et des tuples de valeurs sans exécuter le SQL arbitraire sur le serveur.
* Support des insertions multi-lignes et des valeurs échappées (guillemets, apostrophes, NULL).

### C. Fichiers d'Exportation MongoDB (`.json`, `.jsonl`, `.mongo`)
* Import direct de fichiers générés par `mongoexport` ou exports MongoDB Studio.
* **Formats acceptés :** Tableau JSON complet (`[ {...}, {...} ]`) ou flux JSON Lines (1 document JSON par ligne).
* **Déballage transparent BSON :** Conversion automatique des identifiants `{"$oid": "..."}`, des décimaux `{"$numberDecimal": "..."}` et des entiers `{"$numberInt": "..."}`.

### D. MongoDB Atlas (Liaison API Cloud)
* Connexion sans dépendance native lourde grâce à l'**Atlas Data API**.
* Paramètres requis : URL Data API avec clé (`connectionUri?apiKey=...`), nom de la base de données (`database`), nom de la collection (`collection`).
* Mapping personnalisé des champs document vers le modèle produit PagePilot.

### E. Supabase (Liaison API Cloud)
* Connexion directe à l'API PostgREST de Supabase.
* Paramètres requis : URL du projet (`https://xyz.supabase.co`), clé d'API (`anon` ou `service_role`), nom de la table (`tableName`).
* Mapping automatique ou manuel des colonnes PostgreSQL vers les attributs produit.

### F. Base de Données SQL Serveur (PostgreSQL / MySQL direct)
* Connexion JDBC directe avec mode `READ ONLY` forcé et timeout strict (8 secondes).
* Validation d'hôte sur liste blanche pour éviter les attaques SSRF.

### G. API REST Externe
* Consommation d'un endpoint JSON tiers avec token Bearer optionnel et navigation par JSON Pointer (`/items`, `/data/products`).

---

## 4. Matrice des Endpoints REST

| Méthode | Endpoint | Format In | Format Out | Rôle |
|:---:|:---|:---:|:---:|:---|
| `GET` | `/api/auth/csrf` | - | `application/json` | Jeton CSRF pour sécurisation SPA |
| `POST` | `/api/auth/register` | `application/json` | `application/json` | Inscription nouveau tenant |
| `POST` | `/api/auth/login` | `application/json` | `application/json` | Connexion & émission cookie `PP_ACCESS` |
| `GET` | `/api/profile` | - | `application/xml` | Consultation du profil tenant |
| `PUT` | `/api/profile` | `application/xml` | `application/xml` | Mise à jour du profil en XML |
| `GET` | `/api/catalogue` | - | `application/xml` | Récupération du catalogue XML validé (`catalogue.xsd`) |
| `POST` | `/api/catalogue/import` | `multipart/form-data` | `application/xml` | Import XML validé par schéma XSD |
| `POST` | `/api/catalogues/preview/file` | `multipart/form-data` | `application/json` | Prévisualisation fichier (Excel, CSV, SQL dump `.sql`, Mongo `.json`/`.jsonl`) |
| `POST` | `/api/catalogues/import/file` | `multipart/form-data` | `application/json` | Import effectif d'un fichier (Excel, CSV, SQL dump `.sql`, Mongo `.json`/`.jsonl`) |
| `POST` | `/api/catalogues/import/mongodb` | `application/json` | `application/json` | Import produits depuis MongoDB Atlas Data API |
| `POST` | `/api/catalogues/import/supabase` | `application/json` | `application/json` | Import produits depuis Supabase PostgREST |
| `POST` | `/api/catalogues/import/database` | `application/json` | `application/json` | Import produits depuis PostgreSQL ou MySQL |
| `POST` | `/api/catalogues/import/rest` | `application/json` | `application/json` | Import produits depuis une API REST distante |
| `GET` | `/api/catalogues/current` | - | `application/json` | État courant et compteurs du catalogue |
| `GET` | `/api/catalogues/history` | - | `application/json` | Historique des imports (+ajoutés, ~modifiés, -supprimés) |
| `GET` | `/api/config/keys` | - | `application/json` ou `XML` | Consultation des clés API enregistrées (masquées) |
| `PUT` | `/api/config/keys` | `application/json` | `application/json` | Sauvegarde chiffrée des clés IA et Meta Graph |
| `POST` | `/api/config/keys/test-ai` | `application/json` | `application/json` | Test en direct de l'inférence IA (Gemini/OpenAI) |
| `POST` | `/api/config/keys/test-meta` | `application/json` | `application/json` | Test du jeton Meta avec **diagnostic spécialisé** (identifie si l'erreur vient du Jeton ou de l'ID de Page) + auto-détection de la Page |
| `GET` | `/api/config/keys/models?provider=gemini[&apiKey=...]` | - | `application/json` | Liste **en direct** des modèles IA disponibles (Gemini ou OpenAI) depuis leur API officielle — fallback gracieux sur une liste par défaut si clé absente ou invalide |
| `POST` | `/api/inbox/process` | `application/xml` | `application/xml` | Traitement IA d'un message client avec scoring |
| `POST` | `/api/content/generate-post` | `application/xml` | `application/xml` | Génération de variantes de posts ancrées sur XML |
| `GET` | `/api/pages` | - | `application/xml` | Liste des pages Facebook connectées |
| `DELETE` | `/api/pages/{pageId}` | - | `application/xml` | Déconnexion d'une page Facebook |
| `POST` | `/api/meta/webhook` | `application/json` | `application/json` | Ingestion des webhooks Meta signés HMAC |

---

## 5. Configuration des Clés API & Guides Illustrés

La page `/keys` propose la saisie et le test en temps réel de deux clés indispensables :
1. **Clé 1 — Intelligence Artificielle :** Google Gemini (quota gratuit, 15 req/min, 1M tokens) ou OpenAI.
2. **Clé 2 — Meta Graph API Facebook :** Page Access Token (`EAABwz...`). L'ID et le Nom de Page sont **facultatifs** — ils sont détectés automatiquement si vous ne les saisissez pas.

### Chargement dynamique des modèles IA (nouveauté)

La liste déroulante **"Modèle d'inférence"** charge les modèles **en temps réel** depuis l'API officielle du fournisseur choisi :

- **Gemini :** interroge `https://generativelanguage.googleapis.com/v1beta/models?key=KEY&pageSize=50`, filtre les modèles d'inférence (exclut embedding/aqa), et les trie Flash en tête.
- **OpenAI :** interroge `https://api.openai.com/v1/models`, filtre les modèles `gpt-*` stables.
- **Auto-refresh :** la liste se recharge automatiquement quand le fournisseur change ou quand l'utilisateur saisit une nouvelle clé (debounce 600ms).
- **Badge de statut :** `🟢 X modèles en direct` (vert) si l'API répond, `⚪ Liste par défaut` (gris) si clé absente/invalide.
- **Fallback gracieux :** si la clé n'est pas encore saisie ou est invalide, une liste de modèles recommandés codés en dur est affichée — aucun blocage UX.
- **Endpoint backend :** `GET /api/config/keys/models?provider=gemini[&apiKey=...]` — peut aussi utiliser la clé chiffrée en base si `apiKey` est absent.

### Diagnostic d'erreur Meta intelligent (nouveauté)

Lors du test du jeton Meta, le système identifie **précisément** l'origine du problème :
- **Jeton invalide ou expiré :** `❌ Problème de Jeton : ... (code 190)` → Regenerez votre jeton dans Graph Explorer.
- **ID de Page introuvable :** `❌ Problème d'ID de Page : L'ID (xxxxx) est introuvable. Note : votre jeton appartient à la Page "Nom" (ID: yyy)` → Un bouton permet de corriger l'ID en un clic.
- **Succès + auto-détection :** `✅ Page Facebook détectée : Nom de la Page (ID: xxxxx)` → La Page ID et le Nom sont auto-remplis.

**Routage intelligent des requêtes :** Si le jeton commence par `EA...` ou dépasse 50 caractères, les appels sont acheminés vers `https://graph.facebook.com` (Meta réel). Sinon, le simulateur local (`http://127.0.0.1:8090`) est utilisé pour les tests.

Pour assister l'utilisateur, des **guides interactifs pas-à-pas** sont intégrés directement dans l'interface, incluant :
* Des **véritables captures d'écran** du portail *Meta for Developers* et *Google AI Studio*.
* Un **curseur de souris animé interactif** pointant avec précision sur les boutons à cliquer, avec positionnement intelligent de l'étiquette (jamais coupée par les bords).
* Un **stepper pédagogique** avec barre de progression et copie en un clic des permissions Facebook requises (`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_messaging`).

---

## 6. Démarrage Rapide

### A. Démarrer le Backend
```powershell
# Compiler et lancer l'API Gateway REST
mvn --batch-mode clean package -DskipTests
java "-Dspring.profiles.active=local" -jar api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar
# L'API tourne sur http://localhost:8080
```

### B. Démarrer le Simulateur Meta (pour tests locaux)
```powershell
java "-Dserver.port=8090" -jar mock-meta/target/mock-meta-0.1.0-SNAPSHOT.jar
# Le simulateur tourne sur http://localhost:8090
```

### C. Démarrer le Frontend Web
```powershell
cd frontend
npm install
npm run dev -- --host
# L'interface est accessible sur http://localhost:3000
```

---

## 7. Exécution des Suites de Tests E2E

Le projet inclut **quatre suites** de tests automatisés de bout en bout couvrant 100% des exigences :

```powershell
# 1. Test des services métier REST XML (Profil, Catalogue XSD, Contenu IA, Inbox, Pages)
node test-e2e-rest.js

# 2. Test de la configuration des clés API (Masquage, Chiffrement, Test IA, Connexion Page)
node test-e2e-keys.js

# 3. Test des connecteurs de catalogue (Import CSV/Excel, SQL dump, MongoDB export, Validation cloud)
node test-e2e-catalogue.js

# 4. Test du diagnostic spécialisé Meta (Token invalide → erreur ciblée, ID Page invalide → suggestion, auto-détection Page)
node test-e2e-meta-specialized.js
```
