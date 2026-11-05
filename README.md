# PagePilot

PagePilot is a course project for SOA and web services. It is a multi-tenant
Facebook Page management SaaS concept: product-aware AI replies, a unified
inbox, and reviewed/scheduled posts, backed by XML contracts and discoverable
SOAP services.

## Project status

Phase 1 — framing and build scaffold — is complete. Phase 2 — XML contracts and
the TP1 core — is implemented and verified. The course PDFs were not available,
so [the course mapping](docs/MAPPING_COURS.md) remains provisional and must be
checked against the course materials when available.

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

## Project map

- contracts/ — versioned XSD and WSDL contracts, XML examples and XSLT
- modules/xml-core/ — course TP1 demonstration (validation, XPath, XSLT, JAXB),
  with XXE, size and depth protections
- soap-services/ — contract-first business services
- registry-uddi/ — UDDI-like service registry
- ai-engine/ — provider-neutral, catalogue-grounded generation
- api-gateway/ — REST BFF, Meta adapter and generated SOAP clients
- mock-meta/ — local Meta behavior for demos
- web/ — Next.js interface, introduced in the UI phase
- deploy/ — local runtime and deployment configuration
- docs/ — architecture, course mapping, benchmark and decisions

## Decisions and research

See [docs/DECISIONS.md](docs/DECISIONS.md), [docs/BENCHMARK.md](docs/BENCHMARK.md),
and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Local configuration

Secrets and credentials must come from environment variables or a local secret
store. Never commit Meta access tokens, AI keys, user data or populated .env
files. Meta credentials and App Review are required for a real Page integration;
the mock server supports the course demonstration without those credentials.
