# CLAUDE.md — axil-rep-FE

Every Claude session MUST read this file first, then the docs listed in "Read before any task". If a doc contradicts this file, stop and ask.

## Repository purpose
Angular web application for all management personas (admin, district manager, supervisor, sales manager, tele sales, warehouse, rep web view) and the pharmacy web portal. What each user sees is controlled by roles and permissions returned by the backend.

AXIL-REP is the production system built from the MedicalTech V1 prototype. It has five repositories sharing one Plane project `axil-rep` (identifier `AXILR`): axil-rep-FE, axil-rep-BE, axil-rep-DB, axil-rep-Mobile, axil-rep-Mobile-ph. This is `axil-rep-FE`; the others are: axil-rep-BE, axil-rep-DB, axil-rep-Mobile, axil-rep-Mobile-ph.

## Approved technology stack
Decisions D1-D7 and the technology table are in `docs/STACK.md`; that file is the source of truth and it marks what is decided, what is only proposed, and which versions are verified. Pin the exact versions of any package in the scaffold task from the package manager, never from memory. Do not add a dependency, framework or version that `docs/STACK.md` does not list. If a task needs something unapproved, stop and ask.

## Architecture
Single-page application organised by feature modules that mirror the Plane epics. Routes are protected by role/permission guards, but the backend is always the enforcer: the UI hides what a role cannot use, the API rejects it. All prices, discounts and stock figures come from the backend; the UI never computes authoritative totals.

## Folder structure
```text
(proposed; becomes real when the scaffold task merges)
src/app/core        auth, guards, interceptors, config loader, i18n
src/app/shared      reusable components, pipes, directives
src/app/features/   one folder per business capability (catalog, orders, warehouse, doctors, visits, reports, ...)
src/assets/i18n     en.json, ar.json
src/environments/   per-deployment environment files (no secrets)
```

## Project conventions and business rules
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

## Read before any task
- `docs/README.md`
- `docs/STACK.md`
- `docs/ARCHITECTURE.md`
- `docs/DEVELOPMENT_WORKFLOW.md`
- `docs/GIT_WORKFLOW.md`
- `docs/PLANE_WORKFLOW.md`
- `docs/CODING_STANDARDS.md`
- `docs/TESTING.md`
- `docs/INTEGRATION.md`
- `docs/PROGRESS.md`

## Plane task workflow (summary; details in docs/PLANE_WORKFLOW.md and docs/DEVELOPMENT_WORKFLOW.md)
1. Pick a task labelled `Frontend` in the Plane project `axil-rep` (identifier `AXILR`), whose title starts with the repo tag for this repo. Read description, acceptance criteria and dependencies. Do not start if a mandatory dependency is not Done.
2. Set it to In Progress only when development actually starts.
3. Branch from latest `dev`, develop, test, update `docs/PROGRESS.md`, push, open a PR to `dev`.
4. Only after the PR exists: set the task to In Review with the PR URL. Done only after the PR is merged into `dev`.

## GitHub branch and PR workflow (details in docs/GIT_WORKFLOW.md)
- Never commit or push directly to `dev`. `dev` must only change through PRs (GitHub does not enforce this; it blocks only force-push and deletion). One task, one branch: `feature/AXILR-<n>-short-name`, `bugfix/AXILR-<n>-short-name`, `docs/AXILR-<n>-short-name`, cut from the latest `dev`.
- PR title `[AXILR-<n>] Title`, target `dev`, includes the Plane task ID and URL, summary, changes, testing, dependencies, known issues and acceptance criteria. No force pushes. Never create a second PR for the same task.

## Progress tracking rules
`docs/PROGRESS.md` is mandatory and must be updated on the task branch before pushing. Every entry references its Plane ID. A task is Completed only when its PR is merged into `dev`. Do not edit another repository's progress file.

## Testing requirements
component tests for each screen, guard and form validation, RTL/Arabic rendering checks, and e2e flows for login, order desk and warehouse dispatch. See `docs/TESTING.md`. Never claim a check passed unless you ran it and saw it pass.

## Security requirements
No tokens in local storage unless the approved auth design says so; sanitise all rendered user content; never ship secrets or per-company credentials in the bundle; role checks mirror but never replace server authorisation. Never commit secrets, tokens, real personal data or per-company credentials.

## Definition of Done
- All acceptance criteria in the Plane task are met and each is addressed in the PR description.
- Build, tests, lint/static analysis that exist for this repo were actually run and pass; results recorded.
- No secrets in the diff; no unrelated changes; no unapproved dependencies.
- `docs/PROGRESS.md` updated and included in the PR; other docs updated if behaviour or architecture changed.
- PR targets `dev`, is approved and merged; Plane task moved to Done with the merged PR URL.

## Hard stops
Ask the user before: initialising a remote, creating or protecting `dev`, adding an unapproved dependency, changing another repository, or doing anything outside the task scope. Plane task IDs look like `AXILR-<number>` (the number is the work item's sequence ID).
