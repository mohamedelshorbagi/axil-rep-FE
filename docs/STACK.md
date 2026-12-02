# Stack — axil-rep-FE

Status date: 2026-12-02. The repository has no code yet, so nothing below has been installed or run.

## Technology table
| Item | Choice | Version / status |
|---|---|---|
| Framework | Angular | 22.3.2 (npm `latest`, verified) |
| Language | TypeScript | `>=6.0 <6.1` (required by @angular/compiler-cli 22.3.2, verified) |
| Runtime for tooling | Node.js | `^22.22.3 || ^24.15.0 || >=26.0.0` (required by @angular/core 22.3.2, verified) |
| UI library | PrimeNG | 22.1.6 (npm `latest`, verified; requires @angular/cdk ^22.1.0) |
| Reactive library | RxJS | 7.8.2 (npm, verified) |
| Maps | Google Maps (key per company) | decided (D5); client library proposed, not chosen |
| State management | Angular signals (built-in) | decided (defaults accepted 2026-12-03) |
| Unit/component tests | Angular CLI default runner | decided (defaults accepted 2026-12-03); confirm at scaffold |
| E2E tests | Playwright | decided (defaults accepted 2026-12-03) |
| Package manager | npm | decided (defaults accepted 2026-12-03) |
| CI | GitHub Actions: build, lint, test on every PR | deferred by the owner; GitHub CI comes later |

Production build is a static bundle served by any web server or container; the customer's environment supplies the API base URL and Maps key at deploy time through runtime configuration, not through source.

## Decisions approved by the project owner (2026-12-02)
| # | Decision | Applies to |
|---|---|---|
| D1 | The SQL in axil-rep-DB is the single source of truth for the schema; migrations are plain SQL run by Flyway. The BE uses EF Core only to map and query tables and has NO EF migrations. | DB, BE |
| D2 | Each company deploys into its own cloud or on-premises. We ship container images and a deployment guide; nothing is tied to one cloud vendor. | all |
| D3 | Auth is ASP.NET Core Identity with JWT access tokens and rotating refresh tokens. Roles and scopes travel as claims. Pharmacies sign in by phone number; the first password is set through an SMS link. | BE, FE, Mobile, Mobile-ph |
| D4 | SMS goes through an ISmsSender interface; provider and credentials are per-company configuration. One real adapter plus a log-only development stub. The first provider is NOT chosen yet. | BE |
| D5 | Maps use Google Maps with an API key supplied per company in configuration. | FE, Mobile, Mobile-ph |
| D6 | Flutter apps use Bloc for state, Drift (SQLite) for local storage and FCM for push. | Mobile, Mobile-ph |
| D7 | The Angular apps use PrimeNG. English and Arabic with RTL are required. | FE |

## Defaults accepted
On 2026-12-03 the project owner accepted every item Claude had proposed. GitHub CI is deferred: no workflow files are added until the owner asks. Still open: the first SMS provider, the background job library (BE), and exact package versions, which the scaffold task pins.

## Version policy
- "Verified" means checked against the package registry or the vendor's support page on 2026-12-02.
- NuGet and pub.dev could not be reached from the session that wrote this file, so those package versions are NOT recorded here. The scaffold task must read the exact versions from the package manager, record them in this file, and have them confirmed in its PR.
- Never copy a version from memory.

## Verification commands
Recorded here by the scaffold task once the project exists. Never claim a check passed unless it was run.
