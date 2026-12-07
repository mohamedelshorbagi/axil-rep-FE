import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, toArray } from 'rxjs';
import { AdminApi, UserSummary } from '../admin/admin.api';
import { AppConfigService } from '../config/app-config.service';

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

/** Null when the area can be saved. Keys are i18n keys. */
export function validateArea(i: SalesAreaInput): string | null {
  if (!i.code.trim() || i.code.trim().length > 40) return 'salesAreas.err.code';
  if (!i.nameEn.trim() || !i.nameAr.trim() || i.nameEn.length > 200 || i.nameAr.length > 200) return 'salesAreas.err.name';
  return null;
}

/** The calls a bulk reassign needs; only the chosen changes are sent. */
export function bulkSteps(pharmacyIds: string[], salesAreaId: string, teleSalesId: string, salesRepId: string): AssignStep[] {
  return pharmacyIds.flatMap((id) => [
    ...(salesAreaId ? [{ path: `${id}/sales-area`, body: { salesAreaId } }] : []),
    ...(teleSalesId ? [{ path: `${id}/tele_sales`, body: { userId: teleSalesId } }] : []),
    ...(salesRepId ? [{ path: `${id}/sales_rep`, body: { userId: salesRepId } }] : []),
  ]);
}

/** Active users who hold the role, as options. */
export function staffOf(users: UserSummary[]): SalesStaff {
  const withRole = (role: string) => users.filter((u) => u.isActive && u.roles.includes(role)).map((u) => ({ id: u.id, fullName: u.fullName }));
  return { teleSales: withRole('tele_sales'), salesReps: withRole('sales_rep') };
}

const USER_PAGE = 200;

@Injectable({ providedIn: 'root' })
export class SalesAreasApi {
  private readonly http = inject(HttpClient);
  private readonly admin = inject(AdminApi);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/sales`;

  areas(): Observable<SalesArea[]> { return this.http.get<SalesArea[]>(`${this.root}/areas`, { params: { includeInactive: true } }); }
  create(i: SalesAreaInput): Observable<SalesArea> { return this.http.post<SalesArea>(`${this.root}/areas`, i); }
  update(id: string, i: SalesAreaInput): Observable<SalesArea> { return this.http.put<SalesArea>(`${this.root}/areas/${id}`, i); }

  /** Needs users.manage. Reads every page of active users. */
  staff(): Observable<SalesStaff> {
    const read = (skip: number, seen: UserSummary[]): Observable<UserSummary[]> =>
      this.admin.listUsers('', true, skip, USER_PAGE).pipe(
        concatMap((p) => {
          const all = [...seen, ...p.items];
          return p.items.length > 0 && all.length < p.total ? read(all.length, all) : of(all);
        }),
      );
    return read(0, []).pipe(map(staffOf));
  }

  pharmacies(f: AssignmentFilters, skip: number, take: number): Observable<AssignmentPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.search.trim()) p = p.set('search', f.search.trim());
    if (f.salesAreaId) p = p.set('salesAreaId', f.salesAreaId);
    if (f.unassigned) p = p.set('unassigned', true);
    return this.http.get<AssignmentPage>(`${this.root}/pharmacies`, { params: p });
  }

  /** Runs the steps one after another and keeps going past a failure, so the result says how much was applied. */
  assign(steps: AssignStep[]): Observable<AssignResult> {
    return from(steps).pipe(
      concatMap((s) => this.http.put(`${this.root}/pharmacies/${s.path}`, s.body).pipe(map(() => true), catchError(() => of(false)))),
      toArray(),
      map((r) => ({ done: r.filter(Boolean).length, failed: r.filter((ok) => !ok).length })),
    );
  }
}
