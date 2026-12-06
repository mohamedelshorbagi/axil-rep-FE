# Progress — axil-rep-FE

- Last updated: 2026-12-05
- Repository: axil-rep-FE (https://github.com/mohamedelshorbagi/axil-rep-FE)
- Source of truth for tasks: Plane project `axil-rep` (identifier `AXILR`)
- Status terms (identical in all five repos): Backlog, Ready for Development, In Progress, In Review, Changes Requested, Ready to Merge, Done, Blocked. A task is Completed only when its PR is merged into `dev`.

## Repository state
Angular 21 + PrimeNG 21 scaffold with login, guards, permission menu and EN/AR RTL is on branch feature/AXILR-43-fe-scaffold (PR to dev). No CI yet. GitHub blocks force-push and deletion on `dev` only; PR-only is a team rule.

## Completed tasks
None.

## In progress
None.

## Waiting for review
- AXILR-47 Admin screens (lazy-loaded routes, each gated by its permission): Users and roles (W-31: table with search, status filter and paging; add/edit dialog with e-mail, phone, roles, reports-to, language and "sees all data"; activate/deactivate with confirmation; send set-password link), Roles and permissions (pick a role, tick permissions, save; the admin role is read-only), Module configuration (W-32: a switch per module, optimistic with rollback), Audit log (filters by item type, action and dates, paging, before/after details). EN/AR with RTL. Validation messages mirror the server rules and clear as the field is fixed; server rules (own account, loops, duplicates) show as messages. Checks run: `ng build` OK (admin screens are separate lazy chunks, initial bundle unchanged); `ng test --watch=false` 47 passed; manual browser run (Chromium) against the real BE (dev with PR #8) and PostgreSQL 16.15: validation, create, duplicate (409), deactivate, own-row has no deactivate, module switch, role permission save, audit rows with actor names, Arabic RTL. Not done: Playwright spec in the repo; the roles screen and audit screen have no prototype layout (built from the same patterns); the prototype's "Areas" free-text field is not built because area scopes need master data (AXILR-53), the dialog offers only "sees all data" and keeps existing area scopes untouched; the prototype says the password link is e-mailed, the system sends it by SMS (owner decision), so the dialog asks for a phone.
- AXILR-54 Pricing rules (W-25, `/admin/pricing`, permission `pricing.manage`): the five rules with number inputs, validation that mirrors the server (non-negative, 4 decimals, percent <= 100, expiry whole months 1..120, points spend > 0), Save is enabled only for a valid change and asks for confirmation before the PUT. Master data (W-33, `/admin/master-data`, permission `master_data.manage`): one tab per list (areas, specialties, classes, expense types, product lines), table with inactive rows dimmed, add/edit dialog (parent area for areas, kind for classes fixed after creation, order for product lines), delete with confirmation; a 409 shows the server message (deactivate instead). Menu entries added; the audit log type filter now includes the pricing and master-data types. Not done: assigning area scopes to a user (the user dialog still only switches "all data"). 62 component tests; build OK; browser check against the real BE and DB.
- AXILR-52 Products screen (W-24, `/catalog/products`, shown for `catalog.manage` or `catalog.availability`, hidden when the catalog module is off): list with search, product-line filter, paging and a Show inactive switch (managers only); the Pre-order / In stock tag is the server's `preOrder` value. `catalog.manage` gets Add and Edit (dialog with English and Arabic name, dose, pack, pharmacy and public price, discount, description, use, how-to, storage, active; validation mirrors the server). `catalog.availability` gets the availability select (automatic, available, unavailable = Pre-order) per row; the row then shows the server's answer. 74 component tests; build OK; browser run against the real BE and DB with an admin and a warehouse manager.
- AXILR-57 Pharmacy registration. Staff screen W-17 (`/registrations`, permission `registrations.review`, menu item): list filtered by status (default Waiting) and search, a Possible match chip on rows that resemble an existing pharmacy, a detail dialog (fields, map pin link to OpenStreetMap, documents opened from the signed-in download, matches with what matched, a strong match (2+ fields) is preselected), Accept (link the chosen match, or create a new pharmacy with an optional code; a request for an existing code needs no choice) and Reject (reason of 10+ characters, switch to also send the reason by SMS). The accept message says when the password-link SMS could not be sent. Public page `/register` (no sign-in; linked from the login page): phone, a switch for an existing pharmacy code, or name, owner, license, commercial register, tax number, area, address, optional map pin (latitude and longitude), three required documents and up to three others (JPEG, PNG, PDF, 5 MB, checked in the browser before upload), then the request number and a status check by number and phone. English and Arabic with RTL. 95 component tests; build OK; browser run against the real BE and DB (public submit with files, status, sign-in as tele sales, preview of a document, reject with SMS, accept into a matched pharmacy). Needs BE PR for `GET /public/registrations/areas` (area list for the public form). The map pin is two number fields for now; a Google Maps picker needs the per-company key (not part of this task). The prototype's W-17 layout was not found in the part of the prototype I read, so the layout follows the other review screens; check it against the prototype.
- AXILR-62 Pharmacy web: shop, cart and checkout (`/shop`, menu item "Shop"). A pharmacy account has no permissions, so the route and the menu item are tied to the role `pharmacy` (`roleGuard`, `MenuItem.role`) and to the `orders` module. Catalog grid (search, product line, 12 per page) with price, product discount and in stock or pre-order tag; the cart keeps only product ids and quantities (saved in the browser under `axil.cart`). Every price on screen comes from `POST /orders/quote`: after any change (quantity, payment, points) the screen asks again, and a newer request cancels an older one so a slow answer cannot overwrite a fresh one. When part of the cart is out of stock the screen shows two summaries (order for delivery, pre-order) with a note. Checkout: cash or credit, points, note, Place order. Each checkout makes one `clientOrderId`; a retry after an error sends the same id, so the server returns the same order instead of a second one, and any change to the cart starts a new id. After placing, the order numbers are shown and the cart is emptied. Saved carts: save the current cart under a name (409 shows "already exists"), load one (products no longer available are named in a warning), delete. EN and AR with RTL. Also: the shell menu now goes above the page on phones (it was a fixed side column). Points: the field is there, but until the points ledger exists (AXILR-118) the server answers that the pharmacy has no points. Icons: PrimeIcons is not installed in this project, so icon-only buttons would be invisible; the new screen uses text labels. Needs BE PR #13 (merged). Tests: 112 (17 new in `shop.spec.ts`, plus menu and guard tests). Also run by hand in Chrome against the real backend and a real PostgreSQL: a pharmacy signed in, put a cash-only in-stock product and an out-of-stock product in the cart, the server priced it (176.40 and 147.00), placing created order 1 and a linked pre-order 2 in the database, the saved cart round-tripped, Arabic is right-to-left, and the page does not scroll sideways at 390 px.
- AXILR-64 Pharmacy web: my orders (`/my-orders`, menu item "My orders", pharmacy role and `orders` module). The list is the server's (newest first, status filter, 10 per page). Each order opens to its lines, the price summary and the history as the server recorded it (who did each step: "You" or "Our team", with the reason). Cancel is offered only in pre-order, requested and awaiting; it asks for an optional reason (500 characters), sends it once (a second tap while it runs is ignored), and if the order moved first (409) it says so and reloads the real status. Order again puts the same products in the cart at today's prices and opens the shop; products that can no longer be ordered are named in a warning and the screen stays. Answers for an order that was closed in the meantime are ignored. EN and AR. Needs BE PR #14 (merged). Not built: report an issue after delivery, because the backend part (AXILR-63 issue reports) has no database table yet. Tests: 126 (14 new in `my-orders.spec.ts`, plus menu tests) and the production build. Not run by hand in a browser this time.
- AXILR-49 i18n and per-company branding: at start-up the app reads `config.json` (API address, Maps key) then the backend `GET /config` (company name, logo, primary colour, default and supported languages, module flags). Brand colour is applied to all PrimeNG components (shades generated from one colour), the document title is the company name, logo shows on login and header, the default language and language switch follow the company's supported languages (switch hidden when only one), menu items can be tied to a module and are hidden when it is off. Checks run: `ng build` OK; `ng test --watch=false` 29 passed; manual browser run against the real BE (PR #7 branch) and PostgreSQL 16.15 with company values set in the database: name, title, colour, logo, language switch without reload, Arabic-only company, sign-in all as expected, no console errors. Not done: Playwright spec in the repo, no menu items are bound to a module yet (later feature tasks add them), BE PR #7 must be merged for the deployed app to get branding.
- AXILR-43 Web shell (PR to dev). Build OK; 22 unit tests passed; browser flow checked manually against real BE+PostgreSQL. Not done: Playwright spec in repo, lint, CORS.

## Blocked
None recorded. All tasks are blocked in practice until the repository has `dev` and the stack is approved.

## Merged PRs
None.

## Known issues
- D7 changed: PrimeNG 22 requires a PrimeUI licence key (banner shown); owner chose PrimeNG 21 (MIT) on Angular 21.
- npm 10.9.9 crashes on the tree; use npm 11.
- BRD/SRS not yet reconciled with the Plane backlog.
- Assumed items to confirm: medical rep GPS zone 200 m; offline conflict rule.
- GitHub CI is deferred by the owner; no automatic checks run yet.

## Pending tasks (all Backlog)
| Plane ID | Task | Story | Status |
|---|---|---|---|
| AXILR-43 | Web shell: login, role-based navigation and route guards | S1.1 | Done |
| AXILR-47 | Admin screens: users and roles, module configuration, audit log | S1.2 | Done |
| AXILR-49 | i18n and theming framework: EN/AR, RTL, per-company branding | S1.3 | Done |
| AXILR-52 | Products management screen | S2.1 | Done |
| AXILR-57 | Registration review screen and pharmacy web registration | S2.3 | In Review |
| AXILR-54 | Pricing/loyalty rules screen and master data screen | S2.2 | In Review |
| AXILR-57 | Registration review screen and pharmacy web registration | S3.1 | Backlog |
| AXILR-62 | Pharmacy web: catalog, cart and checkout | S3.2 | In Review |
| AXILR-64 | Pharmacy web: my orders, tracking, cancel, order again (report issue waits for the BE issue-report API) | S3.3 | In Review |
| AXILR-66 | Tele sales order desk and order detail screens | S4.1 | Backlog |
| AXILR-68 | Special discount decision table and pharmacy web status card | S4.2 | Backlog |
| AXILR-70 | Supervisor check-in report | S4.3 | Backlog |
| AXILR-73 | Warehouse dashboard, stock, receive/write-off, movements | S5.1 | Backlog |
| AXILR-75 | Warehouse orders-to-prepare with printable receipt and samples-to-issue | S5.2 | Backlog |
| AXILR-78 | Doctors, territories and assignment management screens | S6.1 | Backlog |
| AXILR-80 | Weekly plan manager approval and review screens | S6.2 | Backlog |
| AXILR-83 | Visits monitoring and rep web view | S7.1 | Backlog |
| AXILR-85 | Deck management: upload, publish, versions | S7.2 | Backlog |
| AXILR-87 | Marketing activities and ROI screens | S8.1 | Backlog |
| AXILR-89 | Targets management, bulk upload and expense approval screens | S8.2 | Backlog |
| AXILR-91 | Returns desk and pharmacy web return request | S9.1 | Backlog |
| AXILR-93 | Offers management and pharmacy web points/offers view | S9.2 | Backlog |
| AXILR-95 | Notification inbox, badges and SMS report screen | S10.1 | Backlog |
| AXILR-98 | Reports screens with export and SMS report | S10.2 | Backlog |

## Next recommended tasks
Foundation first, after the scaffold/stack approval and `dev` exist: the tasks of story S1.1 for this repo (AXILR-43 Web shell: login, role-based navigation and route guards), then the rest in story order. Respect dependencies: a DB schema task precedes its BE task, which precedes its client tasks.
