<div align="center">

# SocialHub

**Plateforme SaaS orientée services (SOA) pour l’automatisation, la modération intelligente et la publication multi-pages sur les réseaux sociaux, propulsée par l’IA.**

![Node.js](https://img.shields.io/badge/Node.js-20%2B-3F8F94?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-1F3A44?style=for-the-badge&logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-19-3F8F94?style=for-the-badge&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.x-5F7780?style=for-the-badge&logo=vite&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-1F3A44?style=for-the-badge&logo=sqlite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3F8F94?style=for-the-badge&logo=supabase&logoColor=white)

</div>

---

## Aperçu

**SocialHub** centralise la gestion des pages Facebook (messages privés Messenger, commentaires, publications automatisées et catalogue produits) dans une interface unifiée **React 19 + Vite**, orchestrée par une API REST **Node.js / Express** et connectée à **Supabase** ainsi qu’aux modèles d’IA **Gemini** et **Groq** (avec ancrage RAG sur catalogue XML/XSD).

### Fonctionnalités principales

| Module | Description |
|---|---|
| **Auth & Multi-tenant** | Inscription, connexion JWT (`60 j`), rotation de refresh tokens (`family_id`), mode démo 1-clic et contrôle d’accès par rôles (`OWNER`, `ADMIN`, `AGENT`, `READER`). |
| **Inbox Messenger IA** | Réception temps réel des messages via webhooks Meta, brouillons et réponses automatiques générées par IA selon le catalogue et le ton de la marque. |
| **Modération Commentaires** | Suivi des commentaires par page/publication, auto-réponse configurable et filtrage intelligent. |
| **Auto-Posts & Contenu IA** | Planification et génération assistée par IA de publications marketing adaptées aux produits. |
| **Catalogue Multi-Sources** | Import depuis **CSV**, **Excel (`.xlsx`)**, **XML** (validation XSD `urn:pagepilot:catalogue:v1`), **PostgreSQL / Supabase**, **MongoDB** ou API REST externe. |
| **Intégration Meta Graph** | Flux OAuth 2.0 complet, gestion multi-pages, synchronisation Facebook et vérification de signature HMAC-SHA256 sur les webhooks. |

---

## Architecture Orientée Services (SOA)

Le backend **Node.js / Express** agit comme bus et orchestrateur central entre **5 services métier**, la base **Supabase / SQLite** et les modèles **Gemini / Groq** :

```mermaid
flowchart TB
    Client["Client Web · React 19 + Vite.js"] -->|REST · JSON + JWT| Bus["Cœur Node.js · Express (/api)"]

    subgraph Services["5 Services Métier"]
        S1["Auth (JWT · RBAC · AES-256)"]
        S2["Répond aux messages (Messenger)"]
        S3["Répond aux commentaires (Pages FB)"]
        S4["Auto-post (Publications IA)"]
        S5["Intégration des APIs (Meta · Catalogues)"]
    end

    Bus <--> S1
    Bus <--> S2
    Bus <--> S3
    Bus <--> S4
    Bus <--> S5

    Bus <--> DB["SQLite (WAL) & Supabase (PostgreSQL)"]
    Bus <--> AI["Modèle IA (Gemini / Groq · RAG XPath)"]
    DB <-->|Contexte catalogue & historique| AI
```

---

## Stack Technique

| Couche | Technologies |
|---|---|
| **Frontend** | React 19, Vite, React Router 7, Axios, Lucide React |
| **Backend** | Node.js (`>= 18`), Express 4, Helmet, CORS, `express-rate-limit`, `node-cache`, `xml2js` |
| **Persistance** | SQLite (moteur synchrone `node:sqlite`, mode WAL) & connecteur Supabase (PostgreSQL) |
| **Intelligence Artificielle** | Google Gemini, Groq (et fournisseurs compatibles OpenAI) — RAG XPath sur catalogue XML |
| **Sécurité** | JWT (`jsonwebtoken`), hachage `bcryptjs`, chiffrement `AES-256-GCM`, anti-XXE, signatures HMAC-SHA256 |
| **Intégrations** | Meta Graph API `v27.0`, OAuth 2.0, Webhooks, imports CSV / XLSX / XML / SQL / MongoDB |

---

## Démarrage Rapide

### 1. Prérequis

- **Node.js** `>= 18` (recommandé : Node.js 20+ / 24 LTS)
- **npm**

### 2. Installation des dépendances

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Configuration de l’environnement

Copiez `backend/.env.example` vers `backend/.env` (ou créez un `.env` à la racine) et renseignez vos clés :

```bash
cp backend/.env.example backend/.env
```

Variables principales (`backend/.env.example`) :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `8080` | Port du serveur Express |
| `FRONTEND_URL` | `http://localhost:3000` | Origine autorisée par CORS |
| `DATABASE_PATH` | `./data/pagepilot.db` | Chemin de la base SQLite (relatif à `backend/`) |
| `JWT_SECRET` | — | Secret de signature des jetons JWT |
| `TOKEN_ENCRYPTION_KEY` | — | Clé hexadécimale 32 octets (`AES-256-GCM`) |
| `META_APP_ID` / `META_APP_SECRET` | — | Identifiants de l’application Meta |

> Les clés API IA (**Gemini**, **Groq**) et les jetons Meta par espace de travail peuvent également être configurés directement depuis l’interface (`Clés API`) et stockés chiffrés en base.

### 4. Lancement en développement

Ouvrez deux terminaux :

```bash
# Terminal 1 — Backend REST API (http://localhost:8080)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend React + Vite (http://localhost:3000)
cd frontend
npm run dev
```

Le proxy Vite (`frontend/vite.config.js`) redirige automatiquement toutes les requêtes `/api/*` vers `http://localhost:8080`.

### Accès Démo

- **Connexion 1-clic :** bouton *Essayer SocialHub* sur `/login` (`POST /api/auth/demo`)
- **Identifiants de démonstration :** `admin@pagepilot.tn`

---

## Sécurité & Performance

- **Authentification JWT & Révocation :** jetons d’accès signés + table `refresh_tokens` avec `family_id` pour invalider toute la chaîne en cas de réutilisation d’un token révoqué.
- **Chiffrement au repos (`AES-256-GCM`) :** les clés IA et tokens Meta sont chiffrés avec IV aléatoire (12 octets) et tag d’authentification (16 octets).
- **Rate Limiting (`express-rate-limit`) :** limiteur global API (`100 req / 15 min` par IP), limiteur authentification (`10 tentatives / 15 min`) et limiteur dédié IA (`20 req / 15 min`).
- **Cache en mémoire (`node-cache`) :** mise en cache des catalogues (`300 s`), profils (`120 s`) et pages (`60 s`) avec invalidation ciblée lors des écritures.
- **Sécurité XML & HTTP :** en-têtes `Helmet`, CORS restreint au frontend, rejet des déclarations `<!DOCTYPE` / `<!ENTITY` (anti-XXE) et validation XSD.

---

## Points d’Accès REST

| Préfixe | Routeur | Rôle |
|---|---|---|
| `GET /health` | `server.js` | État du serveur, version Node.js et environnement |
| `/api/auth` | `routes/auth.js` | Inscription, connexion, démo, refresh, logout, profil courant |
| `/api/catalogue`, `/api/catalogues` | `routes/catalogue.js` | Lecture XML/JSON, aperçu, import CSV / XLSX / XML / SQL / MongoDB / Supabase / REST |
| `/api/inbox` | `routes/inbox.js` | Événements Messenger, brouillons et envoi de réponses IA |
| `/api/comments` | `routes/comments.js` | Modération des commentaires et réponses automatisées IA |
| `/api/autoposts` | `routes/autoposts.js` | Gestion et planification des publications automatisées |
| `/api/content` | `routes/content.js` | Génération de publications marketing par IA |
| `/api/pages` | `routes/pages.js` | Liste et déconnexion des pages Facebook |
| `/api/profile` | `routes/profile.js` | Profil d’entreprise et langue par défaut |
| `/api/onboarding` | `routes/onboarding.js` | Ton rédactionnel, règles, horaires et services activés |
| `/api/config/keys` | `routes/keys.js` | Gestion chiffrée, test et liste des modèles Gemini / Groq / Meta |
| `/api/meta` | `routes/meta.js` | Flux OAuth 2.0 Meta Graph et sélection de page |
| `/api/meta/webhooks` | `routes/webhooks.js` | Vérification `hub.mode` et réception des webhooks signés HMAC |
| `/api/sync` | `routes/sync.js` | Synchronisation des pages, posts, commentaires et messages |

---

## Structure du Projet

```text
projet-soa/
├── backend/                        # API REST Node.js / Express
│   ├── src/
│   │   ├── config/                 # Variables d'environnement & caches (env.js, cache.js)
│   │   ├── contracts/xsd/          # Schémas XSD (catalogue, messages, profile, service-types)
│   │   ├── db/                     # Initialisation SQLite WAL & migrations (database.js)
│   │   ├── middleware/             # Auth JWT/RBAC, rateLimiter, errorHandler, requestLogger
│   │   ├── routes/                 # Endpoints REST (/api/*)
│   │   ├── services/               # Logique métier (AI, Auth, Meta, FacebookSync, Supabase, Webhooks)
│   │   ├── utils/                  # Chiffrement AES-256-GCM (crypto.js)
│   │   ├── xml/                    # Parsing sécurisé & XPath RAG (xmlUtils.js)
│   │   └── server.js               # Point d'entrée Express
│   ├── .env.example                # Modèle de configuration
│   └── package.json
├── frontend/                       # Application SPA React 19 + Vite
│   ├── public/                     # Favicon
│   ├── src/
│   │   ├── api/                    # Clients Axios par domaine
│   │   ├── assets/                 # Guides visuels (Meta, Gemini, Groq)
│   │   ├── components/             # Layout, ModernSelect, AiPromptTestModal
│   │   ├── context/                # AuthContext & ThemeContext
│   │   ├── pages/                  # Dashboard, Inbox, Comments, AutoPosts, Catalogue, Keys, Profile, Login
│   │   ├── App.jsx                 # Routage principal
│   │   └── main.jsx                # Point d'entrée React
│   ├── vite.config.js              # Configuration Vite & proxy /api -> :8080
│   └── package.json
├── SocialHub_v9.pptx               # Présentation du projet
├── .gitignore
└── README.md
```

---

## Scripts Utiles

```bash
# Backend
cd backend
npm run dev      # Démarrage avec rechargement automatique (nodemon)
npm start        # Démarrage standard (node src/server.js)
npm run lint     # Analyse ESLint sur src/

# Frontend
cd frontend
npm run dev      # Serveur de développement Vite (port 3000)
npm run build    # Build de production dans dist/
npm run lint     # Analyse Oxlint
```
