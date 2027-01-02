# Stack — axil-rep-FE

Status date: 2026-12-03. Scaffold task AXILR-43 installed and ran everything below; versions are the ones in `package.json` / `package-lock.json`.

## Technology table
| Item | Choice | Version / status |
|---|---|---|
| Framework | Angular | 21.2.x (pinned by `package-lock.json`); chosen over 22 because PrimeNG 22 needs a PrimeUI licence key |
| Language | TypeScript | as required by @angular/compiler-cli 21.2.x (see `package.json`) |
| Runtime for tooling | Node.js | `^22.22.3 || ^24.15.0 || >=26.0.0` (required by @angular/core 22.3.2, verified) |
| UI library | PrimeNG | 21.1.10 (MIT, exact pin) with @primeuix/themes 2.0.3 and @angular/cdk 21.2.14; owner chose "PrimeNG 21 (MIT)" on 2026-12-03 |
| Fonts | Inter (English) and IBM Plex Sans Arabic, self-hosted | @fontsource/inter 6.0.3 (owner approved on 2027-01-02, replaces IBM Plex Sans) and @fontsource/ibm-plex-sans-arabic 5.3.1 (owner approved on 2026-12-06); exact pins |
| Reactive library | RxJS | 7.8.2 (npm, verified) |
| Maps | Google Maps (key per company) | decided (D5); client library proposed, not chosen |
| State management | Angular signals (built-in) | decided (defaults accepted 2026-12-03) |
| Unit/component tests | Vitest via `ng test` (Angular 21 default) | in use, 22 tests |
| E2E tests | Playwright | decided; no spec in the repo yet (scaffold flow was checked manually with Playwright) |
| Package manager | npm 11 (`npx -y npm@11 install`; npm 10.9.9 crashes on this dependency tree) | in use |
| CI | GitHub Actions: build, lint, test on every PR | deferred by the owner; GitHub CI comes later |

Production build is a static bundle served by any web server or container; the customer's environment supplies the API base URL and Maps key at deploy time through runtime configuration, not through source.

## Decisions approved by the project owner (2026-12-02)
| # | Decision | Applies to |
|---|---|---|
| D1 | The SQL in axil-rep-DB is the single source of truth for the schema; migrations are plain SQL run by Flyway. The BE uses EF Core only to map and query tables and has NO EF migrations. | DB, BE |
| D2 | Cloud, one deployment per company (on-premises dropped 2026-12-03). | all |
| D3 | Auth is ASP.NET Core Identity with JWT access tokens and rotating refresh tokens. Roles and scopes travel as claims. Pharmacies sign in by phone number; the first password is set through an SMS link. | BE, FE, Mobile, Mobile-ph |
| D4 | SMS goes through an ISmsSender interface; provider and credentials are per-company configuration. One real adapter plus a log-only development stub. The first provider is NOT chosen yet. | BE |
| D5 | Maps use Google Maps with an API key supplied per company in configuration. | FE, Mobile, Mobile-ph |
| D6 | Flutter apps use Bloc for state, Drift (SQLite) for local storage and FCM for push. | Mobile, Mobile-ph |
| D7 | The Angular apps use PrimeNG, now 21.x (MIT) on Angular 21: PrimeNG 22 shows an "Invalid PrimeUI License" banner without a paid/community licence key. English and Arabic with RTL are required. | FE |

## Defaults accepted
On 2026-12-03 the project owner accepted every item Claude had proposed. GitHub CI is deferred: no workflow files are added until the owner asks. Still open: the first SMS provider, the background job library (BE), and exact package versions, which the scaffold task pins.

## Version policy
- "Verified" means checked against the package registry or the vendor's support page on 2026-12-02.
- NuGet and pub.dev could not be reached from the session that wrote this file, so those package versions are NOT recorded here. The scaffold task must read the exact versions from the package manager, record them in this file, and have them confirmed in its PR.
- Never copy a version from memory.

## Verification commands
Run on 2026-12-03 for AXILR-43:
- `npx -y npm@11 install` (use npm 11, not 10)
- `npx ng build` — succeeded (initial bundle about 619 kB; budget warns at 800 kB)
- `npx ng test --watch=false` — 22 tests passed (3 files)
- `ng lint` — not configured, not run
- Dev server: `npx ng serve --port 4200`; `/api` is proxied to http://localhost:5130 (`proxy.conf.json`)
- Runtime config in `public/config.json` (apiBaseUrl, companyName, logoUrl, mapsApiKey); no company value lives in source.
- No primeicons dependency (not in the approved list). Menu icons are inline SVGs taken from the V1 prototype (`src/app/shared/icon.ts`).
