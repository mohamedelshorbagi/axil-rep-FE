# Integration — axil-rep-FE

## How this repo connects to the others
Calls the axil-rep-BE REST API only. It never talks to the database. Company branding, locales and module on/off flags are fetched from the BE configuration endpoint at start-up. Shared contracts (DTOs/OpenAPI) are owned by axil-rep-BE; FE consumes them.

Related repositories: axil-rep-BE (REST API consumer).

## Rules
- Contracts are owned by the producing repo (DB owns schema, BE owns the API). A consumer task starts only after the producing task is merged to `dev`.
- Cross-repo work is split into one Plane task per repo (each with its own branch and PR). Never edit another repository as part of an ordinary task.
- Breaking a contract requires coordinated tasks in every affected repo before merge; note the order in the task descriptions.
- Per-company deployment: connection addresses, credentials and branding come from environment/configuration, never from source.

## Typical task dependency direction
DB schema task, then BE service task, then FE / Mobile / Mobile-ph screens.

## Local mock API (no backend needed)
`npm run mock` starts `mock-api/server.js` on port 5131 and `npm run start:mock` serves the app with `/api` pointed at it. Port 5130 and `npm start` stay for the real backend. It is plain Node (no dependency), keeps data in memory (restart to reset) and covers every screen the app has today: sign-in, config, catalog, pharmacy orders, the tele sales desk, special discounts, and (in `mock-api/admin.js`) stock, registrations and administration, and (in `mock-api/field.js`) orders to prepare, doctors, territories and weekly plans, and (in `mock-api/notifications.js`) the notification inbox and SMS report. Some mock modules serve APIs that axil-rep-BE does not have yet (their shapes are the front end's proposal): `sales-areas.js`, `check-ins.js`, `visits.js`, `decks.js`. `sales-areas.js` follows the backend's `/sales` endpoints, `pharmacy-stock.js` its `/pharmacy-stock` ones, `check-ins.js` its `/deliveries` ones. All data is fake. Users (password `Mock#123`): `pharmacy@mock.test`, `tele@mock.test`, `sales.manager@mock.test`, `keeper@mock.test`, `district.manager@mock.test`, `admin@mock.test`. It is a stand-in for UI testing only; the real contract is owned by axil-rep-BE.
