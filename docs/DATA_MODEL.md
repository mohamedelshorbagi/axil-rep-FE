# Data model: entities for backend and database planning

Use this with [API_REFERENCE.md](API_REFERENCE.md) (endpoints and DTOs).

Compared on 2026-12-11 with the local copies of `axil-rep-DB` (migrations V001 to V026) and `axil-rep-BE` (commit `112616b`). Those repositories stay the source of truth for their own code. Everything under "Gaps" and "Open decisions" is a **proposal** worked out from the front end, not an agreed design.

## Where things stand

- The database already has tables for almost every feature, 85 in all.
- The backend serves 81 of the 204 endpoints the web app calls. So most of the remaining work is **backend** work on tables that exist.
- A few district manager screens need tables or columns that do not exist yet (see "Gaps").

## Entities by feature

"BE" says whether the backend already serves the feature. Table columns are listed at the end.

| Feature | Main entities (tables) | BE |
|---|---|---|
| Sign in, users, roles, audit | `app_user`, `role`, `permission`, `role_permission`, `user_role`, `user_scope`, `refresh_session`, `password_token`, `audit_log` | done |
| Company settings and modules | `company_setting`, `app_module` | done |
| Master data and pricing rules | `area`, `specialty`, `customer_class`, `expense_type`, `pricing_rule` | done |
| Catalog | `product_line`, `product` | done |
| Pharmacies and registrations | `pharmacy`, `registration_request`, `pharmacy_document` | registrations done; linked pharmacies and SMS switches missing |
| Orders, saved carts, special discount | `customer_order`, `order_line`, `order_status_history`, `saved_cart`, `saved_cart_line`, `special_discount_request` | done (printable pages missing) |
| Warehouse | `stock_batch`, `stock_movement`, `stock_min_level`, `stock_reservation` | done |
| Delivery | `delivery_assignment`, `checkin`, `pod_photo` | dispatch done; delivery check-in views missing |
| Notifications, SMS, push | `notification`, `device_token`, `sms_messages`, `web_push_subscription` | done except the web push public key |
| Files | `stored_file` | missing |
| Doctors and rep areas | `doctor`, `doctor_pharmacy`, `doctor_assignment`, `rep_area` | missing |
| Weekly plans | `weekly_plan`, `plan_day`, `plan_day_type`, `plan_item`, `plan_event` | missing |
| Visits | `visit`, `visit_report`, `visit_sample`, `visit_voice_note`, `visit_availability`, `visit_photo`, `visit_product_rating`, `doctor_request`, `reminder`, `joint_visit` | missing |
| Samples | `sample_balance`, `sample_movement` | missing |
| E-detailing decks | `deck`, `deck_version`, `slide_usage_event` | missing |
| Marketing and ROI | `marketing_request`, `marketing_spend`, `linked_pharmacy_sales` | missing |
| Targets and expenses | `target_period`, `target`, `expense_claim` | missing |
| Returns | `return_request`, `return_line` | missing |
| Points, supplier invoices, offers | `points_ledger`, `points_balance`, `supplier_invoice`, `offer` | missing |
| Sales areas | `sales_area`, `pharmacy_sales_area`, `pharmacy_assignment` | missing |
| Pharmacy stock counts | `pharmacy_stock_record` | missing |
| Forecast and employee sales | `forecast`, `employee_sales_import`, `employee_sales` | missing |
| Master data suggestions | `master_data_suggestion` | missing |
| Offline sync (mobile) | `sync_change`, `client_operation` | not used by the web app |

## Core relationships

```mermaid
erDiagram
  app_user ||--o{ user_role : has
  role ||--o{ user_role : given_to
  app_user |o--o| pharmacy : signs_in_as
  area ||--o{ pharmacy : holds
  pharmacy ||--o{ customer_order : places
  customer_order ||--|{ order_line : contains
  product ||--o{ order_line : ordered
  product_line ||--o{ product : groups
  product ||--o{ stock_batch : stocked_as
  customer_order |o--o| delivery_assignment : delivered_by
  doctor }o--o{ pharmacy : linked_through_doctor_pharmacy
  app_user ||--o{ doctor_assignment : covers
  doctor ||--o{ doctor_assignment : covered_by
  app_user ||--o{ weekly_plan : writes
  weekly_plan ||--o{ plan_item : schedules
  plan_item |o--o| visit : done_as
  doctor ||--o{ visit : receives
  visit ||--o{ visit_sample : hands_out
  app_user ||--o{ sample_balance : carries
  app_user ||--o{ marketing_request : asks
  app_user ||--o{ expense_claim : claims
  app_user ||--o{ target : has
```

## Gaps the district manager screens need

These screens were built against the mock only. Their shapes were chosen by the front end, so confirm them before building.

| Screen needs | Today in the database | Proposal |
|---|---|---|
| Monthly sample allocation per rep and product, which the manager can raise or lower (`PUT /samples/allocations`) | `sample_movement` of type `allocation` accepts only positive units; there is no monthly plan | New table `sample_allocation (month date, rep_id, product_id, units int >= 0, set_by, updated_at)`, unique on month + rep + product. Post `sample_movement` rows when stock is handed over |
| Reps asking for more samples, with approve or reject (`/samples/requests`) | No table | New table `sample_request (id, rep_id, product_id, units int > 0, reason, status pending/approved/rejected, decided_by, decided_at, reject_reason, created_at)` |
| Warehouse batches and units available for samples (`Allocation.batches`) | `stock_batch` does not separate sample stock from sale stock | Decide whether samples are their own products, a flag on the batch, or a separate stock |
| Joint visits: confirm, or propose another time (`/joint-visits`) | `joint_visit` has status `requested/accepted/declined/done` and no proposed time. It needs a plan item or a visit | Add `proposed_for timestamptz`. Map UI `pending` to `requested` and `confirmed` to `accepted`. Take the requested time from `plan_item` |
| Sales against target per product line (dashboard `sales.lines`) | `target` is per rep with metric `value/visits/coverage`; no product line | Add a nullable `product_line_id` to `target` (and to its unique key), or a separate line target table |
| Last sync time per rep (`DashboardRep.lastSync`) | No direct column | Use the newest `client_operation.created_at` or `device_token.last_seen_at`, or add `app_user.last_sync_at` |
| Governorate of a pharmacy (`LinkedPharmacy.governorate`) | `area` can nest through `parent_id` | Treat the parent area as the governorate |

Everything else on the dashboard can be calculated, with no new tables:

| Figure | Calculated from |
|---|---|
| Adherence (done / planned) | `plan_item` of approved plans against `visit` |
| Doctor coverage, and coverage by class | `doctor_assignment`, `visit`, `doctor.class_id` |
| Off-schedule visits | `visit` with no `plan_item_id` (confirm this definition) |
| Samples given, signed percentage | `visit_sample`, `visit.signature_file_id` |
| Week's plan status per rep | `weekly_plan.status`: `submitted` is waiting, `approved`, `rejected` is sent back, `draft` or no row is not sent |
| Waiting for you | pending rows in `weekly_plan`, `expense_claim`, `marketing_request`, `sample_request`, `joint_visit` |
| Linked pharmacies: doctors, last month's sales, added by | `doctor_pharmacy`, `linked_pharmacy_sales`, `pharmacy.added_by` |

## Rules the backend must enforce

- Price order: product discount, then 2% cash discount, then special discount, then points. The server recalculates every price.
- Order states and allowed moves: see `docs/SCHEMA.md` in `axil-rep-DB`; a database trigger enforces them. A pharmacy may cancel only in `requested`, `awaiting` or `preorder`.
- Stock is reserved when the order is placed, deducted when it goes out, and picked first-expiry-first.
- Points: 1 point per EGP 10, worth EGP 0.10, expiring after 12 months. Read the rates from `pricing_rule`.
- GPS zones come from `company_setting`. The 200 m medical visit zone is assumed and not yet confirmed.
- Every endpoint checks the permission and the caller's data scope (`user_scope`). The mock checks permissions only.

## Open decisions

1. Confirm the district manager request and response shapes.
2. Where sample stock lives (see gaps).
3. Which source gives "actual sales" per product line: delivered orders or `employee_sales`.
4. The definition of an off-schedule visit.
5. Permission codes the district screens use that are not in the `axil-rep-DB` seeds or migrations, so they need adding: `district.view`, `joint_visits.manage`, `samples.manage`, `pharmacies.view`, `pharmacies.manage`.

## Suggested build order

1. Files, then doctors and rep areas (most other features depend on them).
2. Weekly plans, then visits and samples.
3. District manager screens, including the new tables.
4. Targets, expenses, marketing and ROI.
5. Returns, points, offers, sales areas, pharmacy stock.
6. Reports, forecast, employee sales, printable pages.

## All tables and columns

Taken from the migrations. `→` marks a foreign key. Types and constraints are in `axil-rep-DB/migrations`.

| Table | Migration | Columns |
|---|---|---|
| `role` | V001 | id, code, name_en, name_ar, hierarchy, created_at |
| `permission` | V001 | id, code, description, created_at |
| `role_permission` | V001 | role_id → role, permission_id → permission |
| `app_user` | V001 | id, full_name, email, phone, password_hash, must_set_password, is_active, locale, manager_id → app_user, last_login_at, created_at, updated_at |
| `user_role` | V001 | user_id → app_user, role_id → role |
| `user_scope` | V001 | id, user_id → app_user, scope_type, scope_ref, created_at |
| `refresh_session` | V001 | id, user_id → app_user, family_id, token_hash, issued_at, expires_at, revoked_at, replaced_by → refresh_session, device_info |
| `password_token` | V001 | id, user_id → app_user, purpose, token_hash, created_at, expires_at, used_at |
| `audit_log` | V001 | id, occurred_at, actor_user_id → app_user, on_behalf_of_user_id → app_user, action, entity_type, entity_id, before_data, after_data, ip_address, correlation_id |
| `notification` | V002 | id, user_id → app_user, event_type, title_en, title_ar, body_en, body_ar, ref_type, ref_id, read_at, created_at |
| `device_token` | V002 | id, user_id → app_user, platform, token, last_seen_at, created_at |
| `sms_messages` | V002 | id, recipient_phone, user_id → app_user, pharmacy_id, event_type, body, language, provider, provider_message_id, status, error, attempts, created_at, sent_at, delivered_at |
| `company_setting` | V003 | key, value, description, updated_by → app_user, updated_at |
| `app_module` | V003 | code, name_en, name_ar, enabled, sort_order, updated_by → app_user, updated_at |
| `pricing_rule` | V004 | key, value, unit, description, updated_by → app_user, updated_at |
| `area` | V004 | id, code, name_en, name_ar, parent_id → area, active, created_at, updated_at |
| `specialty` | V004 | id, code, name_en, name_ar, active, created_at, updated_at |
| `customer_class` | V004 | id, kind, code, name_en, name_ar, active, created_at, updated_at |
| `expense_type` | V004 | id, code, name_en, name_ar, active, created_at, updated_at |
| `product_line` | V005 | id, code, name_en, name_ar, active, sort_order, created_at, updated_at |
| `product` | V005 | id, code, line_id → product_line, name_en, name_ar, dose, pack, pharmacy_price, public_price, product_discount_pct, description_en, description_ar, use_en, use_ar, how_to_en, how_to_ar, storage_en, storage_ar, availability_override, active, created_at, updated_at |
| `pharmacy` | V006 | id, system_code, name, owner_name, phone, license_no, commercial_register, tax_no, area_id → area, address, latitude, longitude, app_registered, app_user_id → app_user, class_id → customer_class, added_by → app_user, active, created_at, updated_at, sms_special_discount, sms_offers, sms_points |
| `registration_request` | V006 | id, pharmacy_id → pharmacy, requested_code, name, owner_name, phone, license_no, commercial_register, tax_no, area_id → area, address, latitude, longitude, status, reason, reviewed_by → app_user, reviewed_at, created_at, updated_at |
| `pharmacy_document` | V006 | id, pharmacy_id → pharmacy, registration_request_id → registration_request, kind, storage_ref, file_name, created_at |
| `customer_order` | V007 | id, order_no, pharmacy_id → pharmacy, placed_by → app_user, placed_by_rep, parent_order_id → customer_order, status, payment_method, note, gross_total, product_discount_total, cash_discount_pct, cash_discount_amount, special_discount_kind, special_discount_value, special_discount_amount, special_discount_by → app_user, special_discount_at, points_used, points_value, net_total, reject_reason, cancel_reason, created_at, updated_at |
| `order_line` | V007 | id, order_id → customer_order, product_id → product, qty_requested, qty_accepted, unit_price, product_discount_pct, unit_net_price, created_at |
| `order_status_history` | V007 | id, order_id → customer_order, from_status, to_status, changed_by → app_user, reason, created_at |
| `saved_cart` | V007 | id, pharmacy_id → pharmacy, name, created_by → app_user, created_at, updated_at |
| `saved_cart_line` | V007 | id, cart_id → saved_cart, product_id → product, qty |
| `special_discount_request` | V008 | id, order_id → customer_order, requested_by → app_user, note, status, decided_by → app_user, decision_kind, decision_value, reject_reason, decided_at, created_at, updated_at |
| `stored_file` | V009 | id, owner_type, owner_id, storage_key, original_name, content_type, size_bytes, uploaded_by → app_user, created_at, expires_at, purged_at |
| `delivery_assignment` | V010 | id, order_id → customer_order, assigned_to → app_user, assigned_by → app_user, status, assigned_at, delivered_at, cancelled_at, cancel_reason, client_delivery_id, created_at, updated_at |
| `checkin` | V010 | id, assignment_id → delivery_assignment, user_id → app_user, latitude, longitude, accuracy_m, distance_m, within_zone, reason, mock_location, device_time, client_checkin_id, created_at |
| `pod_photo` | V010 | id, assignment_id → delivery_assignment, file_id → stored_file, taken_at, latitude, longitude, created_by → app_user, created_at |
| `stock_batch` | V011 | id, product_id → product, batch_no, expiry_date, units, created_at, updated_at |
| `stock_movement` | V011 | id, batch_id → stock_batch, type, units, ref_type, ref_id, user_id → app_user, note, created_at |
| `stock_min_level` | V011 | product_id → product, min_units, updated_by → app_user, updated_at |
| `stock_reservation` | V011 | id, order_id → customer_order, product_id → product, units, status, created_at, updated_at, closed_at |
| `doctor` | V012 | id, code, full_name, title, specialty_id → specialty, class_id → customer_class, area_id → area, phone, clinic_address, latitude, longitude, patients_per_week, is_prescriber, visit_days, visit_from, visit_to, active, added_by → app_user, created_at, updated_at |
| `doctor_pharmacy` | V012 | doctor_id → doctor, pharmacy_id → pharmacy, linked_by → app_user, created_at |
| `doctor_assignment` | V012 | id, doctor_id → doctor, rep_id → app_user, assigned_by → app_user, assigned_at, ended_at, ended_by → app_user, reason |
| `rep_area` | V012 | id, rep_id → app_user, area_id → area, assigned_by → app_user, assigned_at, ended_at |
| `plan_day_type` | V013 | code, name_en, name_ar, allows_visits, sort_order |
| `weekly_plan` | V013 | id, rep_id → app_user, week_start, status, submitted_at, decided_by → app_user, decided_at, reject_reason, created_at, updated_at |
| `plan_day` | V013 | plan_id → weekly_plan, day, day_type → plan_day_type, note |
| `plan_item` | V013 | id, plan_id, day, visit_time, doctor_id → doctor, pharmacy_id → pharmacy, outside_hours, outside_reason, added_by → app_user, created_at, updated_at |
| `plan_event` | V013 | id, plan_id → weekly_plan, event, actor_id → app_user, reason, details, created_at |
| `visit` | V014 | id, rep_id → app_user, doctor_id → doctor, pharmacy_id → pharmacy, plan_item_id → plan_item, status, client_visit_id, latitude, longitude, accuracy_m, distance_m, within_zone, reason, mock_location, device_time, completed_at, signature_file_id → stored_file, created_at, updated_at |
| `visit_report` | V014 | visit_id → visit, notes, next_action, next_visit_date, created_at, updated_at |
| `visit_sample` | V014 | id, visit_id → visit, product_id → product, units, created_at |
| `visit_voice_note` | V014 | id, visit_id → visit, file_id → stored_file, duration_s, transcript, client_note_id, created_at |
| `sample_balance` | V015 | rep_id → app_user, product_id → product, units, updated_at |
| `sample_movement` | V015 | id, rep_id → app_user, product_id → product, type, units, visit_sample_id → visit_sample, user_id → app_user, note, created_at |
| `deck` | V015 | id, title, line_id → product_line, active, created_by → app_user, created_at, updated_at |
| `deck_version` | V015 | id, deck_id → deck, version_no, kind, file_id → stored_file, slide_count, status, published_at, published_by → app_user, note, created_by → app_user, created_at |
| `slide_usage_event` | V015 | id, visit_id → visit, deck_version_id → deck_version, slide_no, seconds, shown_at, client_event_id, created_at |
| `marketing_request` | V016 | id, rep_id → app_user, doctor_id → doctor, activity, details, planned_date, requested_amount, status, decided_by → app_user, decided_at, reject_reason, client_request_id, created_at, updated_at |
| `marketing_spend` | V016 | id, request_id → marketing_request, amount, spent_on, receipt_file_id → stored_file, note, recorded_by → app_user, created_at |
| `linked_pharmacy_sales` | V016 | id, pharmacy_id → pharmacy, month, amount, uploaded_by → app_user, created_at, updated_at |
| `target_period` | V017 | id, period_start, period_end, created_at |
| `target` | V017 | id, period_id → target_period, rep_id → app_user, metric, amount, set_by → app_user, created_at, updated_at |
| `expense_claim` | V017 | id, rep_id → app_user, expense_type_id → expense_type, amount, expense_date, description, receipt_file_id → stored_file, status, decided_by → app_user, decided_at, reject_reason, client_claim_id, created_at, updated_at |
| `return_request` | V018 | id, return_no, pharmacy_id → pharmacy, order_id → customer_order, submitted_by → app_user, status, note, decided_by → app_user, decided_at, reject_reason, replacement_order_id → customer_order, received_by → app_user, received_at, created_at, updated_at |
| `return_line` | V018 | id, request_id → return_request, product_id → product, quantity, expiry_date, batch_no, replacement_product_id → product, replacement_quantity, received_condition, received_quantity |
| `points_ledger` | V019 | id, pharmacy_id → pharmacy, type, points, ref_type, ref_id, expires_at, expired_entry_id → points_ledger, user_id → app_user, note, created_at |
| `points_balance` | V019 | pharmacy_id → pharmacy, points, updated_at |
| `supplier_invoice` | V019 | id, pharmacy_id → pharmacy, supplier_name, invoice_no, invoice_date, amount, file_id → stored_file, status, decided_by → app_user, decided_at, reject_reason, points_awarded, created_at, updated_at |
| `offer` | V019 | id, title_en, title_ar, body_en, body_ar, starts_at, ends_at, channel, area_id → area, sms_estimated_count, sms_estimated_cost, status, sent_at, created_by → app_user, created_at, updated_at |
| `sales_area` | V020 | id, code, name_en, name_ar, active, created_at, updated_at |
| `pharmacy_sales_area` | V020 | pharmacy_id → pharmacy, sales_area_id → sales_area, updated_at |
| `pharmacy_assignment` | V020 | id, pharmacy_id → pharmacy, role, user_id → app_user, assigned_by → app_user, assigned_at, ended_at, ended_by → app_user, reason |
| `pharmacy_stock_record` | V021 | id, pharmacy_id → pharmacy, product_id → product, quantity, visit_id → visit, recorded_by → app_user, recorded_at, client_record_id |
| `visit_availability` | V021 | id, visit_id → visit, product_id → product, available, quantity, created_at |
| `visit_photo` | V021 | id, visit_id → visit, file_id → stored_file, caption, taken_at, client_photo_id, created_at |
| `doctor_request` | V022 | id, doctor_id → doctor, rep_id → app_user, visit_id → visit, kind, details, status, resolved_by → app_user, resolved_at, response, client_request_id, created_at, updated_at |
| `reminder` | V022 | id, user_id → app_user, doctor_id → doctor, visit_id → visit, remind_at, text, done_at, notified_at, client_reminder_id, created_at, updated_at |
| `joint_visit` | V022 | id, manager_id → app_user, requested_by → app_user, plan_item_id → plan_item, visit_id → visit, status, note, decided_at, created_at, updated_at |
| `visit_product_rating` | V022 | id, visit_id → visit, product_id → product, rating, comment, created_at |
| `master_data_suggestion` | V023 | id, entity_type, entity_id, changes, note, proposed_by → app_user, status, reviewed_by → app_user, reviewed_at, reject_reason, client_suggestion_id, created_at, updated_at |
| `forecast` | V024 | id, period, product_id → product, quantity, set_by → app_user, created_at, updated_at |
| `employee_sales_import` | V024 | id, uploaded_by → app_user, original_name, row_count, created_at |
| `employee_sales` | V024 | id, import_id → employee_sales_import, employee_id → app_user, month, product_id → product, quantity, amount, created_at, updated_at |
| `web_push_subscription` | V025 | id, user_id → app_user, endpoint, p256dh, auth, user_agent, created_at, last_seen_at |
| `sync_change` | V026 | seq, entity, entity_id, op, changed_at |
| `client_operation` | V026 | client_id, user_id → app_user, kind, result, created_at |
