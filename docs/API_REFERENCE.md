# API reference: endpoints and DTOs

Every HTTP call the web app makes, with its request and response types, for planning the backend and the database. Tables are in [DATA_MODEL.md](DATA_MODEL.md).

Generated on 2026-12-11 from the front end's API clients. **Backend** means a matching route (method and path) exists in `axil-rep-BE` at local commit `112616b`; it does not prove the request and response shapes match. **Mock** means `mock-api/` answers the route.

Paths are relative to the API base URL (`/api` in development). All requests except `/config`, `/auth/*` and `/public/*` send `Authorization: Bearer <access token>`. Paged lists take `skip` and `take` and answer `{ items, total }`. Errors answer `{ title, error, status }` in the mock.

## Summary

| Area | Endpoints | In backend | Still to build |
|---|---:|---:|---:|
| [Administration](#administration) | 21 | 21 | 0 |
| [Authentication](#authentication) | 3 | 3 | 0 |
| [Catalog](#catalog) | 4 | 4 | 0 |
| [Company configuration](#company-configuration) | 1 | 1 | 0 |
| [Delivery check-ins](#delivery-check-ins) | 2 | 0 | 2 |
| [District manager](#district-manager) | 12 | 0 | 12 |
| [Doctors and rep areas](#doctors-and-rep-areas) | 12 | 0 | 12 |
| [E-detailing decks](#e-detailing-decks) | 8 | 0 | 8 |
| [Files](#files) | 2 | 0 | 2 |
| [Forecast and employee sales](#forecast-and-employee-sales) | 5 | 0 | 5 |
| [Fulfilment](#fulfilment) | 6 | 6 | 0 |
| [Inventory](#inventory) | 7 | 7 | 0 |
| [Marketing and ROI](#marketing-and-roi) | 9 | 0 | 9 |
| [Master data suggestions](#master-data-suggestions) | 2 | 0 | 2 |
| [Medical rep](#medical-rep) | 31 | 1 | 30 |
| [Notifications and SMS](#notifications-and-sms) | 7 | 7 | 0 |
| [Offers and points](#offers-and-points) | 10 | 0 | 10 |
| [Order desk (tele sales)](#order-desk-tele-sales) | 6 | 6 | 0 |
| [Pharmacy SMS switches](#pharmacy-sms-switches) | 2 | 0 | 2 |
| [Pharmacy orders and saved carts](#pharmacy-orders-and-saved-carts) | 11 | 11 | 0 |
| [Pharmacy registrations](#pharmacy-registrations) | 8 | 8 | 0 |
| [Pharmacy stock](#pharmacy-stock) | 3 | 0 | 3 |
| [Printable pages](#printable-pages) | 3 | 0 | 3 |
| [Reports](#reports) | 1 | 0 | 1 |
| [Returns](#returns) | 6 | 0 | 6 |
| [Sales areas](#sales-areas) | 7 | 0 | 7 |
| [Special discounts](#special-discounts) | 6 | 6 | 0 |
| [Targets and expenses](#targets-and-expenses) | 3 | 0 | 3 |
| [Web push](#web-push) | 3 | 2 | 1 |
| [Weekly plan review](#weekly-plan-review) | 5 | 0 | 5 |
| **Total** | **206** | **83** | **123** |

## Administration

Client: [`src/app/core/admin/admin.api.ts`](../src/app/core/admin/admin.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/admin/users` | `skip` `take` `search` `active` |  | `Page<UserSummary>` | yes | yes |
| POST | `/admin/users` |  | `{ ...form, roleCodes, scopes, }` where `form: UserForm, roleCodes: string[], scopes: Scope[]` | `{ user: UserSummary; passwordLinkSent: boolean }` | yes | yes |
| PUT | `/admin/users/{id}` |  | `UserForm` | `UserSummary` | yes | yes |
| PUT | `/admin/users/{id}/roles` |  | `{ codes }` where `codes: string[]` | `UserSummary` | yes | yes |
| PUT | `/admin/users/{id}/scopes` |  | `{ scopes }` where `scopes: Scope[]` | `UserSummary` | yes | yes |
| PUT | `/admin/users/{id}/active` |  | `{ enabled }` where `enabled: boolean` | `UserSummary` | yes | yes |
| POST | `/admin/users/{id}/password-link` |  | `{}` | `void` | yes | yes |
| GET | `/admin/hierarchy` |  |  | `HierarchyMember[]` | yes | yes |
| PUT | `/admin/hierarchy/{id}/manager` |  | `{ managerId }` where `managerId: string \| null` | `HierarchyMember` | yes | yes |
| GET | `/admin/roles` |  |  | `RoleInfo[]` | yes | yes |
| GET | `/admin/permissions` |  |  | `PermissionInfo[]` | yes | yes |
| PUT | `/admin/roles/{roleId}/permissions` |  | `{ codes }` where `codes: string[]` | `RoleInfo` | yes | yes |
| GET | `/admin/modules` |  |  | `ModuleInfo[]` | yes | yes |
| PUT | `/admin/modules/{code}` |  | `{ enabled }` where `enabled: boolean` | `void` | yes | yes |
| GET | `/admin/audit` | `skip` `take` `entityType` `action` `from` `to` |  | `Page<AuditEntry>` | yes | yes |
| GET | `/admin/pricing-rules` |  |  | `PricingRule[]` | yes | yes |
| PUT | `/admin/pricing-rules/{key}` |  | `{ value }` where `value: number` | `PricingRule` | yes | yes |
| GET | `/master/{list}` | `includeInactive` |  | `MasterItem[]` | yes | yes |
| POST | `/admin/master/{list}` |  | `MasterInput` | `MasterItem` | yes | yes |
| PUT | `/admin/master/{list}/{id}` |  | `MasterInput` | `MasterItem` | yes | yes |
| DELETE | `/admin/master/{list}/{id}` |  |  | `void` | yes | yes |

### DTOs

```ts
export interface Scope {
  type: string;
  ref: string | null;
}

export interface UserSummary {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  locale: 'en' | 'ar';
  isActive: boolean;
  mustSetPassword: boolean;
  managerId: string | null;
  lastLoginAt: string | null;
  roles: string[];
  scopes: Scope[];
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface RoleInfo {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  hierarchy: string;
  permissions: string[];
}

export interface PermissionInfo {
  code: string;
  description: string;
}

export interface AuditEntry {
  id: number;
  occurredAt: string;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  ip: string | null;
}

export interface UserForm {
  fullName: string;
  email: string | null;
  phone: string | null;
  locale: 'en' | 'ar';
  managerId: string | null;
}

export interface AuditFilter {
  entityType?: string;
  action?: string;
  from?: string;
  to?: string;
  skip?: number;
  take?: number;
}

export interface PricingRule {
  key: string;
  value: number;
  unit: string;
  description: string;
  updatedAt: string;
}

export type MasterList = 'areas' | 'specialties' | 'classes' | 'expense-types' | 'product-lines';

export interface MasterItem {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  active: boolean;
  parentId: string | null;
  kind: string | null;
  sortOrder: number | null;
}

export interface MasterInput {
  code: string;
  nameEn: string;
  nameAr: string;
  active: boolean;
  parentId?: string | null;
  kind?: string | null;
  sortOrder?: number | null;
}
```

## Authentication

Client: [`src/app/core/auth/auth.service.ts`](../src/app/core/auth/auth.service.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| POST | `/auth/login` |  | `{ identifier, password }` where `identifier: string, password: string` | `TokenPair` | yes | yes |
| POST | `/auth/refresh` |  | `{ refreshToken: current.refreshToken }` | `TokenPair` | yes | yes |
| POST | `/auth/logout` |  | `{ refreshToken: current.refreshToken }` | `void` | yes | yes |

### DTOs

```ts
/** What the access token says about the signed-in user. Roles, permissions and scopes come from the server's claims. */
export interface Session {
  userId: string;
  name: string;
  locale: string;
  roles: string[];
  permissions: string[];
  scopes: string[];
}
```

## Catalog

Client: [`src/app/core/catalog/catalog.api.ts`](../src/app/core/catalog/catalog.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/catalog/products` | `skip` `take` `lineId` `search` `includeInactive` |  | `Page<Product>` | yes | yes |
| POST | `/admin/products` |  | `ProductInput` | `Product` | yes | yes |
| PUT | `/admin/products/{id}` |  | `ProductInput` | `Product` | yes | yes |
| PUT | `/admin/products/{id}/availability` |  | `{ value }` where `value: AvailabilityOverride` | `Product` | yes | yes |

### DTOs

```ts
export type AvailabilityOverride = 'auto' | 'available' | 'unavailable';

export interface Product {
  id: string;
  code: string;
  lineId: string;
  nameEn: string;
  nameAr: string;
  dose: string | null;
  pack: string | null;
  pharmacyPrice: number;
  publicPrice: number;
  productDiscountPct: number;
  descriptionEn: string | null;
  descriptionAr: string | null;
  useEn: string | null;
  useAr: string | null;
  howToEn: string | null;
  howToAr: string | null;
  storageEn: string | null;
  storageAr: string | null;
  availabilityOverride: AvailabilityOverride;
  active: boolean;
  /** Derived by the server from stock and the manual override. */
  preOrder: boolean;
  availableStock: number | null;
}

/** The fields an edit sends. The availability override has its own call and permission. */
export type ProductInput = Omit<Product, 'id' | 'availabilityOverride' | 'preOrder' | 'availableStock'>;

export interface ProductFilter {
  lineId?: string | null;
  search?: string;
  includeInactive?: boolean;
  skip?: number;
  take?: number;
}
```

## Company configuration

Client: [`src/app/core/config/app-config.service.ts`](../src/app/core/config/app-config.service.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/config` |  |  | `AppConfig` | yes | yes |

## Delivery check-ins

Client: [`src/app/core/check-ins/check-ins.api.ts`](../src/app/core/check-ins/check-ins.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/deliveries` | `skip` `take` `repId` `from` `to` `flagged` |  | `DeliveryPage` | **no** | yes |
| GET | `/deliveries/{id}` |  |  | `DeliveryDetail` | **no** | yes |

### DTOs

```ts
/**
 * Sales rep delivery check-ins for the supervisor (W-45), from the backend's /deliveries endpoints
 * (permission deliveries.view). The list says whether a delivery is flagged; the check-ins themselves
 * (distance, mock location, reason) come with the delivery detail. The server decides what is flagged.
 */
export interface Delivery {
  id: string;
  orderNo: number;
  pharmacyName: string;
  assignedTo: string;
  repName: string;
  status: 'assigned' | 'checked_in' | 'delivered' | 'cancelled';
  assignedAt: string;
  checkInCount: number;
  flagged: boolean;
}

export interface CheckIn { id: string; distanceM: number; withinZone: boolean; reason: string | null; mockLocation: boolean; createdAt: string }

export interface DeliveryPage { items: Delivery[]; total: number }

export interface DeliveryDetail { delivery: Delivery; checkIns: CheckIn[] }

export interface RepOption { id: string; fullName: string }

export interface CheckInFilters { repId: string; from: string; to: string; flaggedOnly: boolean }
```

## District manager

Client: [`src/app/core/district/district.api.ts`](../src/app/core/district/district.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/district/dashboard` | `month` |  | `DistrictDashboard` | **no** | yes |
| GET | `/joint-visits` | `skip` `take` `status` |  | `JointPage` | **no** | yes |
| POST | `/joint-visits/{id}/confirm` |  | `{}` | `JointVisit` | **no** | yes |
| POST | `/joint-visits/{id}/propose` |  | `{ at }` where `at: string` | `JointVisit` | **no** | yes |
| GET | `/samples/allocations` | `month` |  | `Allocation` | **no** | yes |
| PUT | `/samples/allocations` |  | `{ month, rows }` where `month: string, rows: AllocationRow[]` | `Allocation` | **no** | yes |
| GET | `/samples/requests` | `skip` `take` `status` |  | `SampleRequestPage` | **no** | yes |
| POST | `/samples/requests/{id}/decision` |  | `{ approve, reason: reason.trim() \|\| null }` where `approve: boolean, reason: string` | `SampleRequest` | **no** | yes |
| GET | `/samples/report` | `from` `to` |  | `SamplesReport` | **no** | yes |
| GET | `/pharmacies/areas` |  |  | `PharmacyArea[]` | **no** | yes |
| POST | `/pharmacies/linked` |  | `NewPharmacy` | `LinkedPharmacy` | **no** | yes |
| GET | `/pharmacies/linked` | `skip` `take` `search` |  | `LinkedPharmacyPage` | **no** | yes |

### DTOs

```ts
export interface DashboardRep { repId: string; repName: string; planned: number; done: number; doctors: number; covered: number; offSchedule: number; samples: number; lastSync: string | null }

export interface DistrictDashboard {
  month: string; repCount: number; doctorCount: number;
  adherence: { done: number; planned: number; previousPct: number | null };
  coverage: { covered: number; total: number; previousPct: number | null };
  offSchedule: { count: number; previous: number | null };
  samplesGiven: { units: number; products: number; pendingRequests: number };
  visitsPerDay: { day: string; planned: number; done: number }[];
  coverageByClass: { classCode: string; covered: number; total: number }[];
  /** Sales over the whole calendar quarter that holds the month. */
  sales: { elapsedDays: number; periodDays: number; lines: { name: string; actual: number; target: number }[] };
  /** Small trend lines for the five figures, oldest first. */
  trends: { adherence: number[]; coverage: number[]; offSchedule: number[]; samples: number[]; sales: number[] };
  weekPlans: { week: number; dueDate: string | null; rows: WeekPlanRow[] };
  waiting: WaitingItem[];
  reps: DashboardRep[];
}

export type WeekPlanStatus = 'approved' | 'waiting' | 'sent_back' | 'not_sent';

export interface WeekPlanRow { repId: string; repName: string; status: WeekPlanStatus; visits: number | null }

export type WaitingKind = 'plan' | 'expense' | 'marketing' | 'samples' | 'joint';

export interface WaitingItem { kind: WaitingKind; repName: string; text: string; link: string }

export interface JointVisit { id: string; repId: string; repName: string; doctorName: string; requestedFor: string; reason: string | null; status: string; proposedFor: string | null }

export interface JointPage { items: JointVisit[]; total: number }

export interface SampleProduct { id: string; code: string; name: string }

export interface AllocationRep { repId: string; repName: string; units: Record<string, number> }

export interface AllocationBatch { productId: string; batch: string; expiry: string; available: number }

export interface Allocation { month: string; products: SampleProduct[]; reps: AllocationRep[]; batches: AllocationBatch[] }

export interface AllocationRow { repId: string; productId: string; units: number }

export interface SampleRequest { id: string; repId: string; repName: string; productId: string; productName: string; units: number; reason: string | null; leftInBag: number; status: string; decidedAt: string | null; rejectReason: string | null }

export interface SampleRequestPage { items: SampleRequest[]; total: number }

export interface SamplesReport {
  from: string; to: string;
  byProduct: { productId: string; name: string; units: number }[];
  byRep: { repId: string; repName: string; units: number; doctors: number; signedPct: number }[];
}

export interface LinkedPharmacy { id: string; systemCode: string; name: string; areaName: string | null; governorate: string | null; address: string | null; addedBy: string | null; phone: string | null; appRegistered: boolean; doctors: string[]; lastMonthSales: number | null }

export interface PharmacyArea { id: string; name: string; governorate: string }

export interface NewPharmacy { name: string; areaId: string; address: string; phone: string | null }

export interface LinkedPharmacyPage { items: LinkedPharmacy[]; total: number }
```

## Doctors and rep areas

Client: [`src/app/core/doctors/doctors.api.ts`](../src/app/core/doctors/doctors.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/doctors` | `skip` `take` `search` `areaId` `specialtyId` `classId` `repId` `unassigned` `includeInactive` |  | `DoctorPage` | **no** | yes |
| POST | `/doctors` |  | `DoctorInput` | `Doctor` | **no** | yes |
| PUT | `/doctors/{id}` |  | `DoctorInput` | `Doctor` | **no** | yes |
| GET | `/doctors/{id}/pharmacies` |  |  | `LinkedPharmacy[]` | **no** | yes |
| POST | `/doctors/{id}/pharmacies` |  | `{ pharmacyId }` where `pharmacyId: string` | `LinkedPharmacy[]` | **no** | yes |
| DELETE | `/doctors/{id}/pharmacies/{pharmacyId}` |  |  | `LinkedPharmacy[]` | **no** | yes |
| PUT | `/doctors/{id}/rep` |  | `{ repId, reason: reason.trim() \|\| null }` where `repId: string \| null, reason: string` | `Doctor` | **no** | yes |
| GET | `/doctors/{id}/assignments` |  |  | `AssignmentEntry[]` | **no** | yes |
| GET | `/doctors/lookups/reps` |  |  | `RepOption[]` | **no** | yes |
| GET | `/doctors/lookups/pharmacies` | `search` |  | `PharmacyOption[]` | **no** | yes |
| GET | `/reps/{repId}/areas` |  |  | `string[]` | **no** | yes |
| PUT | `/reps/{repId}/areas` |  | `{ areaIds }` where `areaIds: string[]` | `string[]` | **no** | yes |

### DTOs

```ts
export interface Doctor {
  id: string;
  code: string | null;
  fullName: string;
  title: string | null;
  specialtyId: string | null;
  classId: string | null;
  areaId: string | null;
  phone: string | null;
  clinicAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  patientsPerWeek: number | null;
  isPrescriber: boolean;
  visitDays: number[] | null;
  visitFrom: string | null;
  visitTo: string | null;
  active: boolean;
  repId: string | null;
  repName: string | null;
  pharmacyCount: number;
}

export type DoctorInput = Omit<Doctor, 'id' | 'repId' | 'repName' | 'pharmacyCount'>;

export interface DoctorPage { items: Doctor[]; total: number }

export interface LinkedPharmacy { pharmacyId: string; systemCode: string; name: string; appRegistered: boolean; areaId: string | null }

export interface AssignmentEntry { id: string; repId: string; repName: string; assignedAt: string; assignedBy: string | null; endedAt: string | null; reason: string | null }

export interface RepOption { id: string; fullName: string }

export interface PharmacyOption { id: string; systemCode: string; name: string; areaId: string | null }

export interface DoctorFilters { search: string; areaId: string; specialtyId: string; classId: string; repId: string; unassigned: boolean; includeInactive: boolean }
```

## E-detailing decks

Client: [`src/app/core/decks/decks.api.ts`](../src/app/core/decks/decks.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/decks/{id}/usage` | `version` |  | `UsageReport` | **no** | yes |
| GET | `/decks` |  |  | `Deck[]` | **no** | yes |
| GET | `/decks/{id}` |  |  | `DeckDetail` | **no** | yes |
| POST | `/decks` |  | `{ title, lineId }` where `title: string, lineId: string \| null` | `Deck` | **no** | yes |
| PUT | `/decks/{id}` |  | `{ title?: string; active?: boolean }` | `Deck` | **no** | yes |
| POST | `/decks/{id}/versions` |  | `VersionInput` | `DeckVersion` | **no** | yes |
| POST | `/decks/versions/{versionId}/publish` |  | `{}` | `DeckVersion` | **no** | yes |
| DELETE | `/decks/versions/{versionId}` |  |  | `void` | **no** | yes |

### DTOs

```ts
/**
 * The e-detailing library (backend /decks, permission decks.manage). A version starts as a draft; publishing
 * makes it the one reps present. A published version cannot be deleted, only followed by a new one.
 */
export interface Deck { id: string; title: string; lineId: string | null; active: boolean; createdAt: string; latestPublished: number | null; draftVersion: number | null }

export type DeckKind = 'pdf' | 'pptx' | 'image';

export interface DeckVersion {
  id: string;
  versionNo: number;
  kind: string;
  fileId: string;
  slideCount: number | null;
  status: 'draft' | 'published' | string;
  publishedAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface DeckDetail { deck: Deck; versions: DeckVersion[] }

export interface SlideUsage { slideNo: number; views: number; totalSeconds: number; averageSeconds: number }

export interface UsageReport { deckId: string; versionNo: number | null; slides: SlideUsage[] }

export interface VersionInput { kind: DeckKind; fileId: string; slideCount: number | null; note: string | null }
```

## Files

Client: [`src/app/core/files/files.api.ts`](../src/app/core/files/files.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| POST | `/files` |  | `multipart/form-data: kind, file` | `StoredFile` | **no** | yes |
| GET | `/files/{id}/content` |  |  | `blob` | **no** | yes |

### DTOs

```ts
export interface StoredFile { id: string; originalName: string; contentType: string; sizeBytes: number }
```

## Forecast and employee sales

Client: [`src/app/core/forecast/forecast.api.ts`](../src/app/core/forecast/forecast.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/forecast` | `from` `to` |  | `ForecastRow[]` | **no** | no |
| PUT | `/forecast` |  | `{ period, items }` where `period: string, items: ForecastItem[]` | `ForecastResult` | **no** | no |
| POST | `/employee-sales/preview` |  | `{ fileName, csv }` where `fileName: string, csv: string` | `SalesPreview` | **no** | no |
| POST | `/employee-sales/upload` |  | `{ fileName, csv }` where `fileName: string, csv: string` | `SalesImportResult` | **no** | no |
| GET | `/employee-sales/imports` |  |  | `SalesImport[]` | **no** | no |

### DTOs

```ts
export interface ForecastRow { period: string; productId: string; productCode: string; nameEn: string; nameAr: string; quantity: number }

export interface ForecastItem { productCode: string; quantity: number }

export interface ForecastResult { period: string; created: number; updated: number }

export interface SalesPreviewRow { line: number; employeeEmail: string | null; month: string | null; productCode: string | null; quantity: number | null; amount: number | null; replaces: boolean; error: string | null }

export interface SalesPreview { rows: SalesPreviewRow[]; valid: number; invalid: number; replaces: number }

export interface SalesImport { id: string; fileName: string | null; rowCount: number; uploadedByName: string | null; createdAt: string }

export interface SalesImportResult { importId: string; rows: number; replaced: number }
```

## Fulfilment

Client: [`src/app/core/fulfilment/fulfilment.api.ts`](../src/app/core/fulfilment/fulfilment.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/fulfilment/orders` | `status` `skip` `take` |  | `DeskOrderPage` | yes | yes |
| GET | `/fulfilment/orders/{id}` |  |  | `PickPlan` | yes | yes |
| POST | `/fulfilment/orders/{id}/prepare` |  | `{}` | `PickPlan` | yes | yes |
| POST | `/fulfilment/orders/{id}/short-pick` |  | `{ lines, reason: reason.trim() }` where `lines: { productId: string; qty: number }[], reason: string` | `ShortPickResult` | yes | yes |
| POST | `/fulfilment/orders/{id}/dispatch` |  | `{ deliveryRepId }` where `deliveryRepId: string` | `PickPlan` | yes | yes |
| GET | `/fulfilment/delivery-reps` |  |  | `DeliveryRep[]` | yes | yes |

### DTOs

```ts
export interface PickPart { batchId: string; batchNo: string; expiryDate: string; units: number }

export interface PickLine { productId: string; code: string; nameEn: string; nameAr: string; qty: number; held: number; parts: PickPart[]; covered: boolean }

export interface PickPlan { order: Order; pharmacyName: string; lines: PickLine[]; canDispatch: boolean; deliveryRepId: string | null }

export interface ShortPickResult { plan: PickPlan; preorderId: string | null }

export interface DeliveryRep { id: string; fullName: string; phone: string | null }
```

## Inventory

Client: [`src/app/core/inventory/inventory.api.ts`](../src/app/core/inventory/inventory.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/inventory/stock` | `skip` `take` `search` `lowOnly` |  | `StockLevelPage` | yes | yes |
| GET | `/inventory/stock/{productId}/batches` | `includeEmpty` |  | `StockBatch[]` | yes | yes |
| GET | `/inventory/movements` | `skip` `take` `productId` |  | `StockMovementPage` | yes | yes |
| POST | `/inventory/receive` |  | `ReceiveRequest` | `StockBatch` | yes | yes |
| POST | `/inventory/count` |  | `{ batchId, newUnits, note }` where `batchId: string, newUnits: number, note: string` | `StockBatch` | yes | yes |
| POST | `/inventory/write-off` |  | `{ batchId, units, note }` where `batchId: string, units: number, note: string` | `StockBatch` | yes | yes |
| PUT | `/inventory/stock/{productId}/min-level` |  | `{ minUnits }` where `minUnits: number` | `StockLevel` | yes | yes |

### DTOs

```ts
export interface StockLevel {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  onHand: number;
  reserved: number;
  available: number;
  minUnits: number | null;
  low: boolean;
}

export interface StockLevelPage { items: StockLevel[]; total: number }

export interface StockBatch {
  id: string;
  productId: string;
  batchNo: string;
  expiryDate: string;
  units: number;
  expired: boolean;
}

export interface StockMovement {
  id: number;
  batchId: string;
  batchNo: string;
  productId: string;
  type: string;
  units: number;
  refType: string | null;
  refId: string | null;
  userId: string | null;
  note: string | null;
  at: string;
}

export interface StockMovementPage { items: StockMovement[]; total: number }

export interface ReceiveRequest { productId: string; batchNo: string; expiryDate: string; units: number; note: string | null }

export type ExpiryState = 'expired' | 'soon' | 'ok';
```

## Marketing and ROI

Client: [`src/app/core/marketing/marketing.api.ts`](../src/app/core/marketing/marketing.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/marketing/requests` | `skip` `take` `status` |  | `MarketingPage` | **no** | yes |
| POST | `/marketing/requests` |  | `{ doctorId: d.doctorId, activity: d.activity.trim(), details: d.details.trim() \|\| null, plannedDate: d.plannedDate \|\| null, requestedAmount: d.requestedAmount, clientRequestId: crypto.randomUUID(), }` where `d: RequestDraft` | `MarketingRequest` | **no** | yes |
| POST | `/marketing/requests/{id}/cancel` |  | `{}` | `MarketingRequest` | **no** | yes |
| POST | `/marketing/requests/{id}/decision` |  | `{ approve, reason: reason.trim() \|\| null }` where `approve: boolean, reason: string` | `MarketingRequest` | **no** | no |
| GET | `/marketing/requests/{id}/spend` |  |  | `Spend[]` | **no** | yes |
| POST | `/marketing/requests/{id}/spend` |  | `{ amount, spentOn, receiptFileId: null, note: note.trim() \|\| null }` where `amount: number, spentOn: string, note: string` | `MarketingRequest` | **no** | yes |
| GET | `/marketing/roi` | `from` `to` |  | `RoiReport` | **no** | no |
| POST | `/marketing/sales/preview` |  | `SalesRow[]` | `SalesPreview` | **no** | no |
| POST | `/marketing/sales` |  | `SalesRow[]` | `number` | **no** | no |

### DTOs

```ts
export interface MarketingRequest {
  id: string; repId: string; repName: string; doctorId: string; doctorName: string; activity: string; details: string | null; plannedDate: string | null;
  requestedAmount: number; status: string; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null; spentTotal: number; createdAt: string;
}

export interface MarketingPage { items: MarketingRequest[]; total: number }

export interface Spend { id: string; requestId: string; amount: number; spentOn: string; receiptFileId: string | null; note: string | null; createdAt: string }

export interface RequestDraft { doctorId: string; activity: string; details: string; plannedDate: string; requestedAmount: number | null }

export interface RoiLine { id: string; name: string; cost: number; currentSales: number; previousSales: number; increase: number; roi: number | null }

export interface RoiReport { from: string; to: string; previousFrom: string; previousTo: string; doctors: RoiLine[]; reps: RoiLine[]; total: RoiLine }

export interface SalesRow { pharmacyCode: string; month: string; amount: number | null }

export interface SalesPreview { rows: { line: number; pharmacyCode: string | null; month: string | null; amount: number | null; pharmacyId: string | null; error: string | null }[]; valid: number; invalid: number }
```

## Master data suggestions

Client: [`src/app/core/suggestions/suggestions.api.ts`](../src/app/core/suggestions/suggestions.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/master-data/suggestions` | `skip` `take` `status` `entityType` |  | `SuggestionPage` | **no** | no |
| POST | `/master-data/suggestions/{id}/review` |  | `{ approve, reason: reason.trim() \|\| null }` where `approve: boolean, reason: string` | `Suggestion` | **no** | no |

### DTOs

```ts
export type FieldChange = { from: unknown; to: unknown };

export interface Suggestion {
  id: string; entityType: string; entityId: string; entityName: string; changes: Record<string, FieldChange>; note: string | null;
  proposedBy: string; proposedByName: string; status: string; reviewedBy: string | null; reviewedAt: string | null; rejectReason: string | null; createdAt: string;
}

export interface SuggestionPage { items: Suggestion[]; total: number }
```

## Medical rep

Client: [`src/app/core/rep/rep.api.ts`](../src/app/core/rep/rep.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/plans/mine/overview` |  |  | `{ weeks: PlanWeek[] }` | **no** | yes |
| GET | `/plans/mine/options` |  |  | `PlanOptions` | **no** | yes |
| PUT | `/plans/mine/{weekStart}` |  | `PlanContent` | `Plan` | **no** | yes |
| POST | `/plans/mine/{weekStart}/submit` |  | `{}` | `Plan` | **no** | yes |
| POST | `/plans/mine/{weekStart}/options` |  | `{ perDay, includePharmacies }` where `perDay: number, includePharmacies: boolean` | `GeneratedPlans` | **no** | yes |
| POST | `/plans/mine/{weekStart}/copy-from/{from}` |  | `{}` | `{ plan: Plan; skipped: string[] }` | **no** | yes |
| GET | `/visits` | `take` `skip` `status` `repId` `from` `to` `flagged` |  | `VisitPage & { items: RepVisit[] }` | **no** | yes |
| GET | `/visits/{id}` |  |  | `RepVisitDetail` | **no** | yes |
| POST | `/visits` |  | `CheckIn` | `RepVisit` | **no** | yes |
| PUT | `/visits/{id}/report` |  | `{ notes: notes.trim() \|\| null, nextAction: nextAction.trim() \|\| null, nextVisitDate: nextVisitDate \|\| null }` where `notes: string, nextAction: string, nextVisitDate: string` |  | **no** | yes |
| POST | `/visits/{id}/samples` |  | `{ items }` where `items: { productId: string; units: number }[]` |  | **no** | yes |
| POST | `/visits/{id}/voice-notes` |  | `{ fileId, durationS, clientNoteId: crypto.randomUUID() }` where `fileId: string, durationS: number` |  | **no** | yes |
| POST | `/visits/{id}/complete` |  | `{ signatureFileId }` where `signatureFileId: string \| null` |  | **no** | yes |
| GET | `/visits/{visitId}/ratings` |  |  | `RatingStatus` | **no** | yes |
| PUT | `/visits/{visitId}/ratings` |  | `{ items }` where `items: Rating[]` | `RatingStatus` | **no** | yes |
| GET | `/doctors/{id}` |  |  | `Doctor` | **no** | yes |
| GET | `/doctor-requests` | `take` `status` |  | `{ items: DoctorRequest[]; total: number }` | **no** | yes |
| POST | `/doctor-requests` |  | `{ doctorId, visitId, kind, details: details.trim() \|\| null, clientRequestId: crypto.randomUUID() }` where `doctorId: string, visitId: string \| null, kind: string, details: string` | `DoctorRequest` | **no** | yes |
| GET | `/reminders` |  |  | `Reminder[]` | **no** | yes |
| POST | `/reminders` |  | `{ text: text.trim(), remindAt, doctorId, visitId, clientReminderId: crypto.randomUUID() }` where `text: string, remindAt: string, doctorId: string \| null, visitId: string \| null` | `Reminder` | **no** | yes |
| POST | `/reminders/{id}/done` |  | `{}` |  | **no** | yes |
| GET | `/samples` |  |  | `SampleBalance[]` | **no** | yes |
| GET | `/samples/movements` | `take` |  | `{ items: SampleMovement[]; total: number }` | **no** | yes |
| POST | `/samples/returns` |  | `{ productId, units, note: note.trim() \|\| null }` where `productId: string, units: number, note: string` | `SampleBalance[]` | **no** | yes |
| GET | `/decks/manifest` |  |  | `ManifestItem[]` | **no** | yes |
| GET | `/visits/{visitId}/presentations` |  |  | `VisitPresentation[]` | **no** | yes |
| POST | `/decks/usage` |  | `{ events }` where `events: UsageEvent[]` |  | **no** | yes |
| GET | `/targets` | `from` `to` |  | `TargetReport` | **no** | yes |
| GET | `/expenses` | `take` `skip` `status` |  | `ExpensePage` | **no** | yes |
| GET | `/master/expense-types` |  |  | `ExpenseType[]` | yes | yes |
| POST | `/expenses` |  | `ExpenseInput` | `Expense` | **no** | yes |

### DTOs

```ts
export interface RepVisit extends Visit { doctorId: string | null; pharmacyId: string | null; planItemId: string | null }

export interface SampleLine { id: string; productId: string; code: string; nameEn: string; nameAr: string; units: number }

export interface RepVisitDetail {
  visit: RepVisit;
  report: { notes: string | null; nextAction: string | null; nextVisitDate: string | null } | null;
  samples: SampleLine[];
  voiceNotes: { id: string; fileId: string; durationS: number | null; createdAt: string }[];
}

export interface CheckIn {
  clientVisitId: string; doctorId: string | null; pharmacyId: string | null; planItemId: string | null;
  latitude: number; longitude: number; accuracyM: number | null; deviceTime: string; mockLocation: boolean; reason: string | null;
}

export interface Rating { productId: string; rating: number; comment: string | null }

export interface RatingStatus { visitId: string; ratings: Rating[]; missingProductIds: string[]; complete: boolean }

export interface DoctorRequest { id: string; doctorId: string; doctorName: string; visitId: string | null; kind: string; details: string | null; status: string; response: string | null; createdAt: string }

export interface Reminder { id: string; doctorId: string | null; visitId: string | null; remindAt: string; text: string; doneAt: string | null }

export interface SampleBalance { productId: string; code: string; nameEn: string; nameAr: string; units: number }

export interface SampleMovement { id: number; productId: string; productCode: string; type: string; units: number; note: string | null; createdAt: string }

export interface ManifestItem { deckId: string; title: string; lineId: string | null; versionId: string; versionNo: number; kind: string; fileId: string; contentType: string; slideCount: number | null }

export interface UsageEvent { clientEventId: string; visitId: string; deckVersionId: string; slideNo: number; seconds: number; shownAt: string }

/** What was presented in one visit. PROPOSED shape: the backend records slide times but has no endpoint to read them per visit. */
export interface VisitPresentation { deckId: string; title: string; versionNo: number; slideCount: number | null; slides: { slideNo: number; seconds: number }[] }

export interface PlanWeek { weekStart: string; plan: Plan | null }

export interface PlanOption { code: string; name: string; totalMetres: number; outsideHours: number; content: PlanContent }

export interface GeneratedPlans { weekStart: string; distanceSource: string; options: PlanOption[]; skipped: { name: string; reason: string }[] }

export interface ExpenseInput { expenseTypeId: string; amount: number; expenseDate: string; description: string | null; receiptFileId: string; clientClaimId: string }

export interface ExpenseType { id: string; nameEn: string; nameAr: string; active: boolean }
```

## Notifications and SMS

Client: [`src/app/core/notifications/notifications.api.ts`](../src/app/core/notifications/notifications.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/notifications/unread-count` |  |  | `{ count: number }` | yes | yes |
| GET | `/notifications` | `unreadOnly` `take` |  | `AppNotification[]` | yes | yes |
| POST | `/notifications/{id}/read` |  | `{}` | `void` | yes | yes |
| POST | `/notifications/read-all` |  | `{}` | `{ marked: number }` | yes | yes |
| GET | `/sms/report` |  |  | `SmsCount[]` | yes | yes |
| GET | `/sms/messages` | `status` `skip` `take` |  | `SmsPage` | yes | yes |
| POST | `/sms/messages/{id}/resend` |  | `{}` | `SmsMessage` | yes | yes |

### DTOs

```ts
export interface AppNotification {
  id: string;
  eventType: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  refType: string | null;
  refId: string | null;
  readAt: string | null;
  createdAt: string;
}

export type SmsStatus = (typeof SMS_STATUSES)[number];

type RawStatus = number | string;

export interface SmsMessage {
  id: string;
  recipientPhone: string;
  eventType: string;
  status: RawStatus;
  error: string | null;
  attempts: number;
  createdAt: string;
}

export interface SmsPage { items: SmsMessage[]; total: number }

export interface SmsCount { eventType: string; status: RawStatus; count: number }

export interface SmsReportRow { eventType: string; queued: number; sent: number; delivered: number; failed: number; total: number }
```

## Offers and points

Client: [`src/app/core/offers/offers.api.ts`](../src/app/core/offers/offers.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/desk/offers` | `status` |  | `Offer[]` | **no** | no |
| POST | `/desk/offers` |  | `OfferInput` | `Offer` | **no** | no |
| PUT | `/desk/offers/{id}` |  | `OfferInput` | `Offer` | **no** | no |
| DELETE | `/desk/offers/{id}` |  |  | `void` | **no** | no |
| GET | `/desk/offers/{id}/preview` |  |  | `OfferPreview` | **no** | no |
| POST | `/desk/offers/{id}/send` |  | `{}` | `OfferSendResult` | **no** | no |
| POST | `/desk/offers/{id}/cancel` |  | `{}` | `Offer` | **no** | no |
| GET | `/offers/active` |  |  | `Offer[]` | **no** | no |
| GET | `/points` |  |  | `PointsSummary` | **no** | no |
| GET | `/points/ledger` | `skip` `take` |  | `LedgerPage` | **no** | no |

### DTOs

```ts
export interface Offer {
  id: string; titleEn: string; titleAr: string; bodyEn: string | null; bodyAr: string | null; startsAt: string; endsAt: string; channel: string; areaId: string | null;
  smsEstimatedCount: number | null; smsEstimatedCost: number | null; status: string; sentAt: string | null; createdAt: string;
}

export interface OfferInput { titleEn: string; titleAr: string; bodyEn: string | null; bodyAr: string | null; startsAt: string; endsAt: string; channel: string; areaId: string | null }

export interface OfferPreview { recipients: number; smsCount: number; smsCostPerMessage: number; smsEstimatedCost: number }

export interface OfferSendResult { offer: Offer; notified: number; failed: number; smsAttempted: number }

export interface PointsSummary { pharmacyId: string; balance: number; balanceEgp: number; egpPerPoint: number; pointValueEgp: number; expiryMonths: number; nextExpiry: string | null }

export interface LedgerEntry { id: number; type: string; points: number; refType: string | null; refId: string | null; expiresAt: string | null; note: string | null; createdAt: string }

export interface LedgerPage { items: LedgerEntry[]; total: number }

/** The offer form as typed: local date-times from the picker (yyyy-MM-ddTHH:mm). */
export interface OfferDraft { titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; startsAt: string; endsAt: string; channel: string; areaId: string }
```

## Order desk (tele sales)

Client: [`src/app/core/orders/desk.api.ts`](../src/app/core/orders/desk.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/desk/orders` | `skip` `take` `status` `orderNo` |  | `DeskOrderPage` | yes | yes |
| GET | `/desk/orders/{id}` |  |  | `DeskOrder` | yes | yes |
| PUT | `/desk/orders/{id}/quantities` |  | `{ reason, lines }` where `reason: string, lines: QuantityEdit[]` | `DeskOrder` | yes | yes |
| POST | `/desk/orders/{id}/accept` |  | `{}` | `DeskOrder` | yes | yes |
| POST | `/desk/orders/{id}/reject` |  | `{ reason }` where `reason: string` | `DeskOrder` | yes | yes |
| POST | `/desk/orders/{id}/cancel` |  | `{ reason }` where `reason: string \| null` | `DeskOrder` | yes | yes |

### DTOs

```ts
export interface DeskOrderSummary {
  id: string;
  orderNo: number;
  status: string;
  paymentMethod: PaymentMethod;
  net: number;
  createdAt: string;
  parentOrderId: string | null;
  placedByRep: boolean;
  lineCount: number;
  pharmacyId: string;
  pharmacyName: string;
  areaId: string | null;
}

export interface DeskOrderPage {
  items: DeskOrderSummary[];
  total: number;
}

export interface DeskTimelineEntry {
  fromStatus: string | null;
  toStatus: string;
  at: string;
  changedBy: string | null;
  reason: string | null;
}

export interface DeskOrder {
  order: Order;
  pharmacyName: string;
  areaId: string | null;
  timeline: DeskTimelineEntry[];
}

export interface QuantityEdit {
  productId: string;
  qty: number;
}

export interface DeskQuery {
  status?: string | null;
  orderNo?: number | null;
  skip: number;
  take: number;
}
```

## Pharmacy SMS switches

Client: [`src/app/core/orders/pharmacy-sms.api.ts`](../src/app/core/orders/pharmacy-sms.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/pharmacies/{pharmacyId}/sms-switches` |  |  | `PharmacySmsSwitches` | **no** | no |
| PUT | `/pharmacies/{pharmacyId}/sms-switches` |  | `PharmacySmsSwitches` | `PharmacySmsSwitches` | **no** | no |

### DTOs

```ts
/** Which SMS a pharmacy receives. Each switch is separate. */
export interface PharmacySmsSwitches { specialDiscount: boolean; offers: boolean; points: boolean }

export type SmsSwitchKey = (typeof SMS_SWITCH_KEYS)[number];
```

## Pharmacy orders and saved carts

Client: [`src/app/core/orders/orders.api.ts`](../src/app/core/orders/orders.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| POST | `/orders/quote` |  | `Omit<PlaceOrderRequest, 'clientOrderId'>` | `OrderPlan` | yes | yes |
| POST | `/orders` |  | `PlaceOrderRequest` | `Order[]` | yes | yes |
| GET | `/orders` | `skip` `take` `status` |  | `OrderPage` | yes | yes |
| GET | `/orders/{id}` |  |  | `Order` | yes | yes |
| GET | `/orders/{id}/timeline` |  |  | `TimelineEntry[]` | yes | yes |
| POST | `/orders/{id}/cancel` |  | `{ reason }` where `reason: string \| null` | `Order` | yes | yes |
| POST | `/orders/{id}/reorder` |  | `{}` | `CartView` | yes | yes |
| GET | `/saved-carts` |  |  | `SavedCart[]` | yes | yes |
| GET | `/saved-carts/{id}` |  |  | `CartView` | yes | yes |
| POST | `/saved-carts` |  | `{ name, lines }` where `name: string, lines: CartLineInput[]` | `CartView` | yes | yes |
| DELETE | `/saved-carts/{id}` |  |  | `void` | yes | yes |

### DTOs

```ts
export type PaymentMethod = 'cash' | 'credit';

/** The client sends only what the pharmacy chose. Prices, discounts and totals are always worked out by the server. */
export interface CartLineInput {
  productId: string;
  qty: number;
}

export interface PlaceOrderRequest {
  paymentMethod: PaymentMethod;
  lines: CartLineInput[];
  pointsToUse: number;
  note: string | null;
  /** Made once per checkout, so a second tap or a retry returns the same order instead of a new one. */
  clientOrderId: string;
}

export interface PricedLine {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  qty: number;
  unitPrice: number;
  productDiscountPct: number;
  unitNetPrice: number;
  lineGross: number;
  lineNet: number;
}

export interface PriceBreakdown {
  lines: PricedLine[];
  gross: number;
  productDiscount: number;
  subtotal: number;
  cashDiscountPct: number;
  cashDiscount: number;
  pointsUsed: number;
  pointsValue: number;
  net: number;
  canAskSpecialDiscount: boolean;
}

export interface PlannedOrder {
  status: 'requested' | 'preorder';
  price: PriceBreakdown;
}

/** What the server would create for this cart: an order to fulfil now and, if part is out of stock, a pre-order. */
export interface OrderPlan {
  main: PlannedOrder | null;
  preOrder: PlannedOrder | null;
}

export interface OrderLine {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  qtyRequested: number;
  qtyAccepted: number | null;
  unitPrice: number;
  productDiscountPct: number;
  unitNetPrice: number;
}

export interface Order {
  id: string;
  orderNo: number;
  pharmacyId: string;
  status: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  parentOrderId: string | null;
  gross: number;
  productDiscount: number;
  cashDiscountPct: number;
  cashDiscount: number;
  specialDiscount: number;
  pointsUsed: number;
  pointsValue: number;
  net: number;
  createdAt: string;
  lines: OrderLine[];
}

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderSummary {
  id: string;
  orderNo: number;
  status: string;
  paymentMethod: PaymentMethod;
  net: number;
  createdAt: string;
  parentOrderId: string | null;
  placedByRep: boolean;
  lineCount: number;
}

export interface OrderPage {
  items: OrderSummary[];
  total: number;
}

/** One step of the order's history, in the order it happened. `byPharmacy` is false for steps taken by our staff. */
export interface TimelineEntry {
  fromStatus: string | null;
  toStatus: string;
  at: string;
  byPharmacy: boolean;
  reason: string | null;
}

export interface SavedCart {
  id: string;
  name: string;
  lines: CartLineInput[];
  updatedAt: string;
}

export interface CartLineView {
  productId: string;
  qty: number;
  code: string;
  nameEn: string;
  nameAr: string;
  unitPrice: number;
  unitNetPrice: number;
  preOrder: boolean;
}

/** A saved cart or a reorder at today's prices; `unavailable` are products that can no longer be ordered. */
export interface CartView {
  id: string | null;
  name: string | null;
  lines: CartLineView[];
  unavailable: string[];
}
```

## Pharmacy registrations

Client: [`src/app/core/registrations/registrations.api.ts`](../src/app/core/registrations/registrations.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/public/registrations/areas` |  |  | `PublicArea[]` | yes | yes |
| POST | `/public/registrations` |  | `multipart/form-data: phone, requestedCode or (name, ownerName, licenseNo, commercialRegister, taxNo, areaId, address, latitude, longitude), files license, commercialRegister, taxCard, other` | `RegistrationStatusView` | yes | yes |
| GET | `/public/registrations/{id}` | `phone` |  | `RegistrationStatusView` | yes | yes |
| GET | `/admin/registrations` | `skip` `take` `status` `search` |  | `Page<RegistrationListItem>` | yes | yes |
| GET | `/admin/registrations/{id}` |  |  | `RegistrationDetail` | yes | yes |
| GET | `/admin/registrations/{requestId}/documents/{documentId}` |  |  | `blob` | yes | yes |
| POST | `/admin/registrations/{id}/accept` |  | `{ pharmacyId?: string \| null; newCode?: string \| null }` | `AcceptResult` | yes | yes |
| POST | `/admin/registrations/{id}/reject` |  | `{ reason, sendSms }` where `reason: string, sendSms: boolean` | `RejectResult` | yes | yes |

### DTOs

```ts
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export type DocumentKind = 'license' | 'commercial_register' | 'tax_card' | 'other';

export interface RegistrationDocument {
  id: string;
  kind: DocumentKind;
  fileName: string | null;
}

export interface RegistrationRequest {
  id: string;
  pharmacyId: string | null;
  requestedCode: string | null;
  name: string | null;
  ownerName: string | null;
  phone: string;
  licenseNo: string | null;
  commercialRegister: string | null;
  taxNo: string | null;
  areaId: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: RegistrationStatus;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  documents: RegistrationDocument[];
}

export interface RegistrationListItem {
  request: RegistrationRequest;
  possibleMatch: boolean;
}

export interface PharmacyMatch {
  id: string;
  systemCode: string;
  name: string;
  phone: string | null;
  address: string | null;
  matchedOn: string[];
}

export interface RegistrationDetail {
  request: RegistrationRequest;
  matches: PharmacyMatch[];
  requestedPharmacy: PharmacyMatch | null;
}

export interface AcceptResult {
  detail: RegistrationDetail;
  pharmacyId: string;
  systemCode: string;
  passwordLinkSent: boolean;
}

export interface RejectResult {
  detail: RegistrationDetail;
  smsSent: boolean;
}

export interface RegistrationStatusView {
  id: string;
  status: RegistrationStatus;
  reason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PublicArea {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
}

/** What the pharmacy fills in. Either `requestedCode` (an existing pharmacy) or the new pharmacy's details. */
export interface RegistrationForm {
  phone: string;
  requestedCode: string;
  name: string;
  ownerName: string;
  licenseNo: string;
  commercialRegister: string;
  taxNo: string;
  areaId: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface RegistrationFiles {
  license: File | null;
  commercialRegister: File | null;
  taxCard: File | null;
  other: File[];
}

export interface RegistrationFilter {
  status?: RegistrationStatus | '';
  search?: string;
  skip?: number;
  take?: number;
}
```

## Pharmacy stock

Client: [`src/app/core/pharmacy-stock/pharmacy-stock.api.ts`](../src/app/core/pharmacy-stock/pharmacy-stock.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/pharmacy-stock/{pharmacyId}` |  |  | `StockLine[]` | **no** | yes |
| GET | `/pharmacy-stock/{pharmacyId}/products/{productId}` | `take` |  | `StockHistoryRow[]` | **no** | yes |
| POST | `/pharmacy-stock` |  | `{ pharmacyId, visitId: null, items: rows.map((r) => ({ productId: r.productId, quantity: r.quantity, clientRecordId: crypto.randomUUID() })) }` where `pharmacyId: string, rows: CountDraft[]` | `RecordResult` | **no** | yes |

### DTOs

```ts
export interface StockLine { productId: string; code: string; nameEn: string; nameAr: string; quantity: number; recordedAt: string; visitId: string | null }

export interface StockHistoryRow { id: string; quantity: number; visitId: string | null; recordedBy: string | null; recordedAt: string }

export interface RecordResult { saved: number; duplicates: number }

export interface CountDraft { productId: string; code: string; nameEn: string; nameAr: string; quantity: number | null }
```

## Printable pages

Client: [`src/app/core/print/print-page.service.ts`](../src/app/core/print/print-page.service.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/orders/{id}/print` | `lang` |  | `text` | **no** | no |
| GET | `/desk/orders/{id}/print` | `lang` |  | `text` | **no** | no |
| GET | `/fulfilment/orders/{id}/print` | `lang` |  | `text` | **no** | no |

## Reports

Client: [`src/app/core/reports/reports.api.ts`](../src/app/core/reports/reports.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/reports/{report}` | `from` `to` `groupBy` `type` `days` `expiringInDays` `format` `lang` |  | `ReportTable` | **no** | no |

### DTOs

```ts
export interface ReportTable { title: string; columns: string[]; rows: (string | number | boolean | null)[][] }

export type ReportKey = (typeof REPORTS)[number]['key'];

export interface ReportFilters { from: string; to: string; groupBy: string; type: string; days: number | null; expiringInDays: number | null }
```

## Returns

Client: [`src/app/core/returns/returns.api.ts`](../src/app/core/returns/returns.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| POST | `/returns` |  | `{ note: note.trim() \|\| null, lines }` where `lines: ReturnLineInput[], note: string` | `ReturnView` | **no** | no |
| GET | `/returns` | `status` `skip` `take` |  | `ReturnPage` | **no** | no |
| GET | `/returns/{id}` |  |  | `ReturnView` | **no** | no |
| GET | `/desk/returns` | `status` `skip` `take` |  | `ReturnPage` | **no** | no |
| GET | `/desk/returns/{id}` |  |  | `ReturnView` | **no** | no |
| POST | `/desk/returns/{id}/decision` |  | `{ approve: true, replacements } or { approve: false, reason: reason.trim() }` where `replacements: { lineId: string; quantity: number }[]` | `ReturnView` | **no** | no |

### DTOs

```ts
export interface ReturnLine {
  id: string; productId: string; productCode: string; productNameEn: string; productNameAr: string; quantity: number; expiryDate: string; batchNo: string | null;
  replacementProductId: string | null; replacementQuantity: number | null; receivedCondition: string | null; receivedQuantity: number | null;
}

export interface ReturnView {
  id: string; returnNo: number; pharmacyId: string; pharmacyName: string; pharmacyAreaId: string | null; orderId: string | null; status: string; note: string | null;
  createdAt: string; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null; replacementOrderId: string | null; receivedAt: string | null; lines: ReturnLine[];
}

export interface ReturnSummary { id: string; returnNo: number; pharmacyId: string; pharmacyName: string; status: string; createdAt: string; lineCount: number }

export interface ReturnPage { items: ReturnSummary[]; total: number }

/** A line being typed on the return form. */
export interface DraftReturnLine { productId: string; code: string; name: string; quantity: number | null; expiryDate: string; batchNo: string }

export interface ReturnLineInput { productId: string; quantity: number; expiryDate: string; batchNo: string | null }
```

## Sales areas

Client: [`src/app/core/sales-areas/sales-areas.api.ts`](../src/app/core/sales-areas/sales-areas.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/sales/areas` | `includeInactive` |  | `SalesArea[]` | **no** | yes |
| POST | `/sales/areas` |  | `SalesAreaInput` | `SalesArea` | **no** | yes |
| PUT | `/sales/areas/{id}` |  | `SalesAreaInput` | `SalesArea` | **no** | yes |
| GET | `/sales/pharmacies` | `skip` `take` `search` `salesAreaId` `unassigned` |  | `AssignmentPage` | **no** | yes |
| PUT | `/sales/pharmacies/{pharmacyId}/sales-area` |  | `{ salesAreaId: string }` |  | **no** | yes |
| PUT | `/sales/pharmacies/{pharmacyId}/tele_sales` |  | `{ userId: string }` |  | **no** | yes |
| PUT | `/sales/pharmacies/{pharmacyId}/sales_rep` |  | `{ userId: string }` |  | **no** | yes |

### DTOs

```ts
/**
 * Sales areas and who serves each pharmacy (gap G2), as served by the backend's /sales endpoints.
 * The backend has no bulk change and no staff lookup: a bulk reassign is one call per pharmacy and change,
 * and the people to assign come from the user list, which needs users.manage.
 */
export interface SalesArea { id: string; code: string; nameEn: string; nameAr: string; active: boolean; pharmacyCount: number }

export type SalesAreaInput = Pick<SalesArea, 'code' | 'nameEn' | 'nameAr' | 'active'>;

export interface PharmacyAssignment {
  id: string;
  systemCode: string;
  name: string;
  salesAreaId: string | null;
  teleSalesId: string | null;
  teleSalesName: string | null;
  salesRepId: string | null;
  salesRepName: string | null;
}

export interface AssignmentPage { items: PharmacyAssignment[]; total: number }

export interface StaffOption { id: string; fullName: string }

export interface SalesStaff { teleSales: StaffOption[]; salesReps: StaffOption[] }

/** One PUT of a bulk reassign. */
export interface AssignStep { path: string; body: { salesAreaId: string } | { userId: string } }

export interface AssignResult { done: number; failed: number }

export interface AssignmentFilters { search: string; salesAreaId: string; unassigned: boolean }
```

## Special discounts

Client: [`src/app/core/orders/special-discount.api.ts`](../src/app/core/orders/special-discount.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/orders/{orderId}/special-discount` |  |  | `SpecialDiscountStatusView` | yes | yes |
| POST | `/orders/{orderId}/special-discount` |  | `{ note }` where `note: string \| null` | `SpecialDiscountStatusView` | yes | yes |
| GET | `/special-discounts` | `skip` `take` `status` |  | `SpecialDiscountPage` | yes | yes |
| GET | `/special-discounts/{orderId}` |  |  | `SpecialDiscountDetail` | yes | yes |
| POST | `/special-discounts/{orderId}/approve` |  | `{ kind, value }` where `kind: string, value: number` | `SpecialDiscountDetail` | yes | yes |
| POST | `/special-discounts/{orderId}/reject` |  | `{ reason }` where `reason: string` | `SpecialDiscountDetail` | yes | yes |

### DTOs

```ts
export type SpecialKind = (typeof SPECIAL_KINDS)[number];

export interface SpecialDiscountRequest {
  id: string;
  orderId: string;
  status: string;
  note: string | null;
  requestedAt: string;
  decisionKind: string | null;
  decisionValue: number | null;
  /** EGP taken off the order once approved. */
  amount: number | null;
  rejectReason: string | null;
  decidedAt: string | null;
}

/** What the pharmacy sees on its order: whether it may still ask, and the request when there is one. */
export interface SpecialDiscountStatusView {
  canAsk: boolean;
  threshold: number;
  request: SpecialDiscountRequest | null;
}

export interface SpecialDiscountQueueItem {
  orderId: string;
  orderNo: number;
  orderStatus: string;
  requestStatus: string;
  pharmacyName: string;
  areaId: string | null;
  orderNet: number;
  note: string | null;
  requestedAt: string;
}

export interface SpecialDiscountPage {
  items: SpecialDiscountQueueItem[];
  total: number;
}

export interface SpecialDiscountDetail {
  request: SpecialDiscountRequest;
  order: Order;
  pharmacyName: string;
  areaId: string | null;
}
```

## Targets and expenses

Client: [`src/app/core/targets/targets.api.ts`](../src/app/core/targets/targets.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| POST | `/targets/preview` |  | `{ periodStart, periodEnd, rows }` where `periodStart: string, periodEnd: string, rows: TargetUploadRow[]` | `TargetPreview` | **no** | no |
| POST | `/targets/upload` |  | `{ periodStart, periodEnd, rows }` where `periodStart: string, periodEnd: string, rows: TargetUploadRow[]` | `number` | **no** | no |
| POST | `/expenses/{id}/decision` |  | `{ approve, reason: reason.trim() \|\| null }` where `approve: boolean, reason: string` | `Expense` | **no** | no |

### DTOs

```ts
export interface TargetLine { repId: string; repName: string; metric: string; amount: number; achieved: number; percent: number | null }

export interface TargetReport { periodStart: string; periodEnd: string; lines: TargetLine[] }

export interface TargetUploadRow { repEmail: string; metric: string; amount: number | null }

export interface TargetPreviewRow { line: number; repEmail: string | null; metric: string | null; amount: number | null; repId: string | null; existingAmount: number | null; error: string | null }

export interface TargetPreview { rows: TargetPreviewRow[]; valid: number; invalid: number; replaces: number }

export interface Expense {
  id: string; repId: string; repName: string; expenseTypeId: string; typeNameEn: string; typeNameAr: string; amount: number; expenseDate: string; description: string | null;
  receiptFileId: string; status: string; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null; createdAt: string;
}

export interface ExpensePage { items: Expense[]; total: number; totalAmount: number }
```

## Web push

Client: [`src/app/core/notifications/web-push.service.ts`](../src/app/core/notifications/web-push.service.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| DELETE | `/devices` | `token` |  |  | yes | yes |
| PUT | `/devices` |  | `{ platform: 'web', token: token(subscription) }` where `subscription: PushSubscription` |  | yes | yes |
| GET | `/devices/web-push/public-key` |  |  | `{ publicKey: string }` | **no** | yes |

### DTOs

```ts
/** hidden: the browser cannot, or the company has not switched web push on. */
export type PushState = 'hidden' | 'blocked' | 'off' | 'on';
```

## Weekly plan review

Client: [`src/app/core/plans/plans.api.ts`](../src/app/core/plans/plans.api.ts)

| Method | Path | Query | Request body | Response | Backend | Mock |
|---|---|---|---|---|:-:|:-:|
| GET | `/plans` | `skip` `take` `status` `repId` `weekStart` |  | `PlanPage` | **no** | yes |
| GET | `/plans/{id}` |  |  | `Plan` | **no** | yes |
| GET | `/plans/{id}/options` |  |  | `PlanOptions` | **no** | yes |
| POST | `/plans/{id}/approve` |  | `changes ? { changes } : {}` where `changes: PlanContent \| null` | `Plan` | **no** | yes |
| POST | `/plans/{id}/reject` |  | `{ reason: reason.trim() }` where `reason: string` | `Plan` | **no** | yes |

### DTOs

```ts
export interface PlanItem { id: string; day: string; time: string; doctorId: string | null; pharmacyId: string | null; name: string; classCode: string | null; outsideHours: boolean; outsideReason: string | null }

export interface PlanDay { day: string; dayType: string; note: string | null; items: PlanItem[] }

export interface PlanEvent { id: string; event: string; actorId: string | null; actorName: string | null; reason: string | null; details: string | null; at: string }

export interface PlanStats { visits: number; doctors: number; pharmacyVisits: number; outsideHours: number; classATotal: number; classACovered: number }

export interface Plan {
  id: string; repId: string; repName: string; weekStart: string; status: string; submittedAt: string | null; decidedBy: string | null; decidedAt: string | null;
  rejectReason: string | null; days: PlanDay[]; stats: PlanStats; events: PlanEvent[];
}

export interface PlanSummary { id: string; repId: string; repName: string; weekStart: string; status: string; submittedAt: string | null; visits: number; outsideHours: number }

export interface PlanPage { items: PlanSummary[]; total: number }

export interface PlanDoctor { id: string; name: string; classCode: string | null; visitDays: number[] | null; visitFrom: string | null; visitTo: string | null }

export interface PlanPharmacy { id: string; systemCode: string; name: string }

export interface DayType { code: string; nameEn: string; nameAr: string; allowsVisits: boolean }

export interface PlanOptions { doctors: PlanDoctor[]; pharmacies: PlanPharmacy[]; dayTypes: DayType[] }

/** What the manager edits: a copy of the plan's days with plain fields. */
export interface DraftItem { key: string; time: string; doctorId: string | null; pharmacyId: string | null; name: string; classCode: string | null; reason: string }

export interface DraftDay { day: string; dayType: string; note: string | null; items: DraftItem[] }

export interface PlanContent { days: { day: string; dayType: string; note: string | null; items: { time: string; doctorId: string | null; pharmacyId: string | null; outsideReason: string | null }[] }[] }

export interface ChangeCount { added: number; removed: number; moved: number; dayTypes: number }

export interface CalendarRow { repId: string; repName: string; cells: (PlanSummary | null)[] }
```
