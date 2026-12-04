# Architecture — axil-rep-FE

Status: scaffold (AXILR-43) in place; the folder layout below is real.

## Style and responsibilities
Single-page application organised by feature modules that mirror the Plane epics. Routes are protected by role/permission guards, but the backend is always the enforcer: the UI hides what a role cannot use, the API rejects it. All prices, discounts and stock figures come from the backend; the UI never computes authoritative totals.

## Folder structure
```text
public/config.json     runtime config (apiBaseUrl, companyName, logoUrl, mapsApiKey)
public/i18n/           en.json, ar.json (same keys; RTL via dir)
src/app/core/config    AppConfigService (config.json, then backend /config), branding (brand colour palette)
src/app/core/auth      token storage, AuthService (signals, shared refresh), interceptor, guards
src/app/core/i18n      I18nService, t pipe
src/app/core/layout    shell, permission-driven menu
src/app/features/auth  login
src/app/features/pages dashboard, forbidden, not-found, placeholder
proxy.conf.json        dev proxy /api -> http://localhost:5130
```

## Component boundaries and integration points
Calls the axil-rep-BE REST API only. It never talks to the database. Company branding, locales and module on/off flags are fetched from the BE configuration endpoint at start-up. Shared contracts (DTOs/OpenAPI) are owned by axil-rep-BE; FE consumes them.

## Data flow
Client action, then BE API (authorisation, validation, business rules), then PostgreSQL. Notifications flow from BE events to push/SMS providers and back into in-app inboxes. Offline clients queue changes and replay them with client-generated IDs.

## Business rules that shape this repo
- Price order: product discount, then 2% cash discount, then special discount, then points. The server recalculates every price; client totals are never trusted.
- Special discount: the pharmacy only asks (optional note, no percentage). The sales manager approves with a percentage or EGP value (no cap) or rejects with a reason. The order waits in `awaiting` until decided. Threshold default EGP 5,000 (configurable).
- Points: 1 point per EGP 10 of delivered orders and approved supplier invoices; 1 point = EGP 0.10; points expire after 12 months. All rates come from per-company configuration.
- Order states: preorder, requested, awaiting, accepted, preparing, ontheway, delivered, cancelled, rejected. A pharmacy may cancel only in requested, awaiting or preorder.
- Stock: reserved when the order is placed, deducted when it goes out for delivery, picked first-expiry-first by batch. Available = on hand minus reserved. At 0 available a product becomes Pre-order; pre-orders auto-release when stock is received.
- GPS: sales rep delivery check-in zone 50 m (farther allowed with a reason and flagged to the supervisor). Medical rep visit zone 200 m is ASSUMED and must be confirmed against the BRD; keep it configurable.
- Marketing ROI = (increase - cost) / cost against the preceding equal period. A pharmacy linked to several doctors counts once in team and rep totals.
- White-label: one product deployed separately per company, each with its own database, branding, SMS/push credentials and store apps. No company name, logo, colour or credential may be hard-coded.
- Languages: English and Arabic with full RTL in every client.
- V2 (out of scope for V1): voice-note transcription and automated WhatsApp notifications. A user-initiated WhatsApp share of a deck from the field app is in scope.
- Source of truth: BRD, Requirements Specification V1 and SRS are authoritative (not yet reconciled with the Plane backlog). The MedicalTech V1 prototype (Claude artifact de6b7f0d-1f08-4d0b-affd-6c9694f1eef5) is the UX and rule reference and is READ-ONLY: never edit it or old chats.

## Architectural decisions recorded so far
1. Five separate repositories, one Plane project; the two mobile apps stay separate (field app vs pharmacy app).
2. One product deployed separately per company with its own database and store apps (white-label); everything company-specific is configuration.
3. The pharmacy is available on mobile and web; Angular serves all management personas, driven by roles and permissions.
4. The BE recalculates all prices; the DB enforces integrity; clients never own business totals.
5. Decided 2026-12-02 (details in STACK.md D1-D7): SQL-first schema owned by axil-rep-DB with Flyway; ASP.NET Core Identity + JWT with refresh tokens; EF Core for mapping only; Bloc + Drift + FCM on Flutter; PrimeNG on Angular; Google Maps with a per-company key; customer-owned hosting with container images; SMS behind a provider interface.
6. Still undecided: first SMS provider, CI details and GitHub CI (deferred). Hangfire approved for BE jobs. PrimeNG/Angular are pinned at 21.x (see STACK.md). CORS is not configured in the BE: dev uses the proxy; production needs same-origin serving. Do not decide these inside a feature task.
