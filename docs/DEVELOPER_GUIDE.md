# Developer guide

How to run, build, test, configure and extend the AXIL-REP web app. Commands run from the repository root, in PowerShell.

Related: [API_REFERENCE.md](API_REFERENCE.md), [DATA_MODEL.md](DATA_MODEL.md), [STACK.md](STACK.md), [CODING_STANDARDS.md](CODING_STANDARDS.md), [GIT_WORKFLOW.md](GIT_WORKFLOW.md), [TESTING.md](TESTING.md).

## 1. What you need

- Node.js 22.22.3 or later in the 22 line, 24.15 or later in the 24 line, or 26+
- npm 11 (npm 10.9.9 crashes on this dependency tree)
- Git

## 2. Install

```powershell
npx -y npm@11 install
```

## 3. Run

### With the mock API (no backend needed)

Open two terminals.

Terminal 1, the mock API on port 5131:

```powershell
npm run mock
```

Terminal 2, the app, pointed at the mock:

```powershell
npm run start:mock
```

Open http://localhost:4200. To use another port:

```powershell
npm run start:mock -- --port 4310
```

### With the real backend

Start `axil-rep-BE` on port 5130, then:

```powershell
npm start
```

`npm start` and `npm run start:mock` differ only in where `/api` goes. If every request fails, you probably started one and are running the other server.

### Mock sign-in accounts

All use the same password, which the mock prints when it starts.

| Email | Role |
|---|---|
| `admin@mock.test` | Admin |
| `district.manager@mock.test` | District manager |
| `med.rep@mock.test` | Medical rep |
| `sales.manager@mock.test` | Sales manager |
| `tele@mock.test` | Tele sales |
| `keeper@mock.test` | Warehouse |
| `pharmacy@mock.test` | Pharmacy |

The mock keeps data in memory: restart it to reset. It does not serve every endpoint (see the Mock column in [API_REFERENCE.md](API_REFERENCE.md)); screens that call a missing one show an error.

## 4. Build and test

Production build, written to `dist/axil-rep-fe/browser`:

```powershell
npm run build
```

All tests once:

```powershell
npx ng test --watch=false
```

Tests in watch mode:

```powershell
npm test
```

Rebuild on every change:

```powershell
npm run watch
```

There is no lint step and no CI yet, so run the build and the tests yourself before opening a pull request.

Size limits are in `angular.json` under `budgets`: the first load warns at 800 kB and fails at 1200 kB; one component's styles warn at 4 kB and fail at 8 kB.

## 5. Configuration

There are no `src/environments` files. Configuration is read when the app starts, so one build serves every company.

### `public/config.json` (per deployment)

| Key | Meaning | Default |
|---|---|---|
| `apiBaseUrl` | Where the API is | `/api` |
| `companyName` | Name shown until the backend answers | `AXIL-REP` |
| `logoUrl` | Logo address | empty |
| `mapsApiKey` | Google Maps key for this company | empty |

In a deployment, edit `config.json` next to the built files; no rebuild is needed. This file is downloaded by every browser, so never put a secret in it. Restrict the Maps key to your domain, and do not commit a real one.

### `GET /api/config` (from the backend)

Read after `config.json` and takes priority.

| Key | Meaning |
|---|---|
| `companyName`, `logoUrl` | Branding |
| `primaryColor` | Brand colour as `#rrggbb`; the theme shades are built from it |
| `defaultLocale`, `supportedLocales` | `en`, `ar` |
| `modules` | `{ code, nameEn, nameAr, enabled, sortOrder }`; a disabled module disappears from the menu |

To try a setting locally, change the `/config` answer near the top of `handle()` in `mock-api/server.js` and restart the mock.

### Common changes

| I want to | Change |
|---|---|
| Point at another backend in development | `target` in `proxy.conf.json` |
| Change the mock port | Set `MOCK_PORT`, and `target` in `mock-api/proxy.mock.json` to match |
| Change the app port | `npm start -- --port <number>` |
| Call an API on another domain in production | `apiBaseUrl` in `config.json` (the backend must allow CORS) |
| Change company name, logo, colour | Backend company settings; never hard-code them |
| Turn a feature off | Admin → Modules (`/admin/modules`) |
| Change prices, discount or points rules | Admin → Pricing (`/admin/pricing`) |

## 6. Deploy

1. `npm run build`
2. Copy `dist/axil-rep-fe/browser` to a web server.
3. Edit `config.json` there.
4. Send unknown paths to `index.html`, so reloading a page such as `/district` works.
5. Forward `/api` to the backend (removing the `/api` prefix, as the development proxy does), or set `apiBaseUrl` to the backend's address.
6. Serve over HTTPS. Web push needs it.

## 7. Project layout

```text
public/                config.json, i18n/en.json, i18n/ar.json, push-sw.js
src/styles.scss        shared styles
src/app/app.routes.ts  every route and its permission
src/app/core/          one folder per area: API client and DTOs (*.api.ts); also auth, config, i18n, layout
src/app/features/      screens, one folder per component (.ts, .html, .scss, .spec.ts)
src/app/shared/        reusable pieces (icons, pipes)
mock-api/              the local fake backend, plain Node
docs/                  documentation
```

## 8. Adding a screen

1. **API client.** Add types and calls to `src/app/core/<area>/<area>.api.ts`. Build URLs from `inject(AppConfigService).value.apiBaseUrl`.
2. **Component.** Create `src/app/features/<area>/<name>/` with `<name>.ts`, `.html`, `.scss` and `.spec.ts`. Use standalone components, signals, and `@if` / `@for`.
3. **Route.** Add it in `app.routes.ts` with `canActivate: [permissionGuard]` and `data: { permission: '...' }` (or `anyPermission: [...]`).
4. **Menu.** Add an item to `MENU` in `src/app/core/layout/menu.ts` with `labelKey`, `route`, `icon`, `group`, the same permission and the `module` code.
5. **Text.** Add every key to both `public/i18n/en.json` and `ar.json`.
6. **Mock.** Add the endpoint to a file in `mock-api/`. For a new file, add it to the `features` list in `server.js`.
7. **Tests**, then update `docs/PROGRESS.md`.

### A mock endpoint

Each feature file exports a function that returns a handler. The handler returns `undefined` for paths that are not its own.

```js
module.exports = function createThings({ HttpError, need, page }) {
  const things = [{ id: 't1', name: 'Mock thing' }];
  return function handle(method, path, q, body, c) {
    if (method === 'GET' && path === '/things') { need(c, 'things.view'); return page(things, q); }
    return undefined;
  };
};
```

To give a mock user a new permission, add it to `USERS` in `server.js`, restart the mock, then sign out and in again.

## 9. Languages and right-to-left

- Text lives in `public/i18n/*.json` as flat keys.
- Use `i18n.t('key')`. A missing key shows the key itself.
- There are no placeholders: use `.replace('{name}', value)`.
- In unit tests the files are not loaded, so `t()` returns the key unless you stub `I18nService`.
- Arabic switches the page to right-to-left. Prefer logical CSS (`margin-inline-start`, `text-align: start`) over left and right, and check new screens in both languages.

## 10. Sign-in and permissions

- Sign-in returns an access token and a refresh token, kept in `localStorage` under `axil.session`.
- `auth.interceptor.ts` adds the token to API calls and refreshes once on a 401.
- Guards are in `core/auth/auth.guards.ts`: `authGuard`, `permissionGuard`, `roleGuard`, `anonymousGuard`.
- Hiding a button or route is only for convenience. The backend must check every request.

## 11. Business rules the UI must respect

The server calculates every price, discount and stock figure; the UI only shows them. The rules are listed in [CLAUDE.md](../CLAUDE.md).

## 12. Working on a task

1. Pick a `Frontend` task in the Plane project `axil-rep` and set it In Progress.
2. Branch from the latest `dev`: `feature/AXILR-<n>-short-name` (or `bugfix/`, `docs/`).
3. Develop, build, test, update `docs/PROGRESS.md`.
4. Open a pull request to `dev` titled `[AXILR-<n>] Title`. Never push to `dev` directly.
5. Set the task In Review with the PR link; Done after it is merged.

## 13. Problems and fixes

| Symptom | Cause and fix |
|---|---|
| Every API call fails, sign-in does nothing | The app and the API do not match. For the mock: `npm run mock` plus `npm run start:mock` |
| A new permission or menu item does not appear | Sign out and in again; the permissions are inside the token |
| A menu item is missing | The user lacks the permission, or the module is switched off |
| Text shows as `some.key` | The key is missing from `en.json` or `ar.json` |
| `npm install` crashes | Use `npx -y npm@11 install` |
| Mock change has no effect | Restart `npm run mock` |
| Port already in use | Another copy is running; stop it, or choose another port |
