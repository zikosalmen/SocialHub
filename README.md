# PagePilot SOA — Architecture REST & Échange XML

PagePilot est une plateforme SaaS de gestion de Pages Facebook augmentée par IA, développée dans le cadre du cours d'**Architecture Orientée Services (SOA)**.

Le projet a été modernisé vers une architecture **SOA RESTful** avec **échange de données XML**, **validation stricte par schémas XSD (W3C)**, un moteur **IA Groundé sur catalogue (RAG XPath)** et un frontend moderne sous **React 19 + Vite JS**.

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
                   +-------------------------+-------------------------+
                   |                         |                         |
                   v                         v                         v
     +---------------------------+  +-----------------+  +---------------------------+
     |   Moteur XML & XSD Core   |  |   Moteur IA     |  |   Mock Meta Graph v27.0   |
     |   Validation catalogue.xsd|  |   RAG XPath 1.0 |  |   Simulateur Webhook HMAC |
     |   Blindage Anti-XXE       |  |   Anti-Injection|  |   http://localhost:8090   |
     +---------------------------+  +-----------------+  +---------------------------+
```

---

## 2. Technologies Utilisées

* **Backend :** Java 25 LTS, Spring Boot 3.5.16, Spring Security 6 (JWT HS256, CSRF), Flyway V3
* **Échange de Données :** XML (`application/xml`), XML Schema (`catalogue.xsd`, `service-types.xsd`), XPath 1.0 paramétré
* **Sécurité XML :** Blindage OWASP (cap 1 Mo, DTD désactivé, protection XXE)
* **Intelligence Artificielle :** RAG déterministe sur XML (Zéro-Hallucination), garde-fous anti-injection, routage automatique vers opérateur humain
* **Frontend :** React 19, Vite JS, React Router 7, Axios, Lucide Icons, Glassmorphism UI
* **Intégration Réseaux Sociaux :** Meta Graph API v27.0, Webhooks signés HMAC-SHA256, tokens chiffrés AES-256-GCM

---

## 3. Matrice des Endpoints REST

| Méthode | Endpoint | Format In | Format Out | Rôle |
|:---:|:---|:---:|:---:|:---|
| `GET` | `/api/auth/csrf` | - | `application/json` | Jeton CSRF pour sécurisation SPA |
| `POST` | `/api/auth/register` | `application/json` | `application/json` | Inscription nouveau tenant |
| `POST` | `/api/auth/login` | `application/json` | `application/json` | Connexion & émission cookie `PP_ACCESS` |
| `GET` | `/api/profile` | - | `application/xml` | Consultation du profil tenant |
| `PUT` | `/api/profile` | `application/xml` | `application/xml` | Mise à jour du nom et de la langue par défaut |
| `GET` | `/api/catalogue` | - | `application/xml` | Récupération du catalogue XML validé |
| `POST` | `/api/catalogue/import` | `multipart/form-data` | `application/xml` | Import & validation stricte selon `catalogue.xsd` |
| `GET` | `/api/catalogue/products` | Query Params | `application/xml` | Recherche produits par catégorie / prix |
| `POST` | `/api/inbox/process` | `application/xml` | `application/xml` | Traitement IA d'un message client Facebook |
| `POST` | `/api/content/generate-post` | `application/xml` | `application/xml` | Génération de variantes de posts avec preuves XML |
| `GET` | `/api/pages` | - | `application/xml` | Liste des pages Facebook connectées |
| `DELETE` | `/api/pages/{pageId}` | - | `application/xml` | Déconnexion d'une page Facebook |
| `POST` | `/api/meta/webhook` | `application/json` | `application/json` | Ingestion des webhooks Meta signés HMAC |

---

## 4. Démarrage Rapide

### A. Démarrer le Backend
```powershell
# Compiler et lancer l'API Gateway REST
mvn --batch-mode clean package -DskipTests
java "-Dserver.port=8080" -jar api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar
```

### B. Démarrer le Simulateur Meta (Optionnel pour démo)
```powershell
java "-Dserver.port=8090" -jar mock-meta/target/mock-meta-0.1.0-SNAPSHOT.jar
```

### C. Démarrer le Frontend Web
```powershell
cd frontend
npm install
npm run dev
# L'interface est disponible sur http://localhost:3000
```

---

## 5. Exécution des Tests E2E Automatisés

Un script de test de bout en bout valide l'ensemble des flux REST XML :

```powershell
node test-e2e-rest.js
```

Résultats vérifiés :
* Validation CSRF & Inscription dynamique
* Vérification email via boîte dev
* Authentification JWT avec cookie `PP_ACCESS`
* Consultation et mise à jour de profil en XML
* Importation et validation XSD de catalogue
* Génération de variantes Facebook ancrées sur catalogue XML
* Traitement de messagerie avec scoring de confiance
