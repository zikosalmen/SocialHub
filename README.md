# PagePilot

PagePilot is a course project for SOA and web services. It is a multi-tenant
Facebook Page management SaaS concept: product-aware AI replies, a unified
inbox, and reviewed/scheduled posts, backed by XML contracts and discoverable
SOAP services.

## Project status

Phases 1–4 are implemented: XML contracts and TP1 core, SOAP business endpoints,
the UDDI-like registry, generated JAX-WS clients, gateway authentication,
tenant-scoped onboarding and catalogue imports. The course PDFs were not
available, so [the course mapping](docs/MAPPING_COURS.md) remains provisional
and must be checked against the course materials when available. Meta and AI
behavior are later phases.

## Technology baseline

- Java 25, Maven, Spring Boot 3.5.16, Spring Web Services 4.1.x
- XML, XSD, XPath, XSLT, JAXB and Jakarta XML Web Services
- Next.js App Router, TypeScript and Tailwind for the web client (later phase)
- PostgreSQL and Flyway for tenant data; connector and deployment choices are
  recorded in [the architecture](docs/ARCHITECTURE.md)
- Meta Graph API version is configurable; the initial value is v27.0 as of
  2026-11-05 and must be rechecked before Meta integration

## Build

Requirements: JDK 25 and Maven 3.6.3 or newer.

~~~powershell
mvn --batch-mode verify
~~~

The frontend and Docker Compose runtime will be added in their implementation
phases. Docker is not installed in the current development environment.

Run the XML contract and TP1 checks:

~~~powershell
mvn --batch-mode -pl modules/xml-core -am verify
~~~

See [the XML core README](modules/xml-core/README.md) for the executable demo.

Run gateway, SOAP discovery and security tests:

~~~powershell
mvn --batch-mode -pl api-gateway -am verify
~~~

The registry listens on port 8082 and the five SOAP business services listen on
port 8081. Both bind to `127.0.0.1` by default because the demo registry does
not yet authenticate publishers. For an isolated multi-container network, set
`SERVER_ADDRESS` to the service interface and keep both ports private until
authentication and network controls are added. Their WSDLs are served at
`/soap/registry.wsdl` and
`/soap/{profile,page-connection,knowledge,conversation,content}.wsdl`. The
business service process publishes its endpoints to the registry at startup;
configure `PAGEPILOT_REGISTRY_ENDPOINT` and
`PAGEPILOT_SERVICES_PUBLIC_BASE_URL` when running in containers. The gateway's
`PagePilotDiscoveryClient` resolves KnowledgeService before calling it. Its
registry-provided host must be listed in
`pagepilot.discovery.allowed-origins` (default: `http://localhost:8081`). Set
`PAGEPILOT_DISCOVERY_ALLOWED_ORIGINS` when the service has another container
origin. The allowlist includes scheme and port, and discovery enforces the
fixed SOAP path.

SOAP POST bodies are capped at 1 MiB before SAAJ parses them. The demo registry
keeps at most 1,000 records in memory and accepts only HTTP(S) service URLs.

The catalogue, profile, post variants and message response are deterministic
demo behavior. The gateway now persists canonical product catalogues and
onboarding data per tenant. Page connection returns `simulated`; no Facebook token is used.
The cross-module discovery workflow is verified with an in-memory adapter and
each SOAP handler is verified through Spring-WS mock transport. A live TCP
integration test could not start embedded Tomcat in this Windows JDK 25
environment because its selector loopback pipe fails to connect; run the live
service check on a host with a working Java loopback transport.

## Project map

- contracts/ — versioned XSD and WSDL contracts, XML examples and XSLT
- modules/xml-core/ — course TP1 demonstration (validation, XPath, XSLT, JAXB),
  with XXE, size and depth protections
- soap-support/ — shared 1 MiB SOAP ingress limit applied before XML parsing
- soap-services/ — contract-first business services
- registry-uddi/ — UDDI-like service registry
- ai-engine/ — provider-neutral, catalogue-grounded generation
- api-gateway/ — REST BFF, Meta adapter and generated SOAP clients
- mock-meta/ — local Meta behavior for demos
- web/ — Next.js interface, introduced in the UI phase
- deploy/ — local runtime and deployment configuration
- docs/ — architecture, course mapping, benchmark and decisions

## Gateway local setup

By default the gateway uses an in-memory H2 database and a local-only email
outbox. Package the gateway and its local modules, then run its executable jar:

~~~powershell
mvn --batch-mode -pl api-gateway -am package
java -jar api-gateway/target/api-gateway-0.1.0-SNAPSHOT.jar
~~~

The API is available at `http://localhost:8080` (the web interface comes in a
later phase). The verification link is available from
`GET /api/dev/mailbox/{email}` on the local machine only. Its temporary JWT
signing key and database are reset when the process restarts.

For a PostgreSQL deployment, set `SPRING_PROFILES_ACTIVE=postgres`,
`DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`,
`PAGEPILOT_JWT_SECRET_BASE64` (at least 32 random bytes, Base64 encoded),
`SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`,
`SPRING_MAIL_PASSWORD`, `PAGEPILOT_MAIL_FROM`, `PAGEPILOT_WEB_BASE_URL` and
`PAGEPILOT_WEB_ORIGIN`. Database catalogue imports remain disabled until the operator sets comma-separated `PAGEPILOT_DATABASE_ALLOWED_HOSTS` and
`PAGEPILOT_DATABASE_ALLOWED_RELATIONS`. Use a host or an exact `host:port` pair;
each relation is a simple table or view name. The connector rejects free SQL.

The REST catalogue connector accepts only HTTPS on port 443 and public DNS
addresses. Customer API tokens are submitted for a single import and are not
stored. Database credentials are also transient; the operator allowlists the
host and relation before an import can run. Scheduled sync, persisted connector
profiles and optional TOTP are not implemented in this phase. Production
deployments still need distributed request throttling at the trusted ingress.
The service ignores forwarded headers by default; configure a reverse proxy to
strip client-supplied forwarding headers before introducing trusted proxy
handling.

## Decisions and research

See [docs/DECISIONS.md](docs/DECISIONS.md), [docs/BENCHMARK.md](docs/BENCHMARK.md),
and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Local configuration

Secrets and credentials must come from environment variables or a local secret
store. Never commit Meta access tokens, AI keys, user data or populated .env
files. Meta credentials and App Review are required for a real Page integration;
the mock server supports the course demonstration without those credentials.
