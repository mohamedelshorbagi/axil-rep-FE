import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/**
 * Sales areas and who serves each pharmacy (gap G2). The backend part does not exist yet:
 * these shapes are the front end's proposal and are served only by mock-api/.
 */
export interface SalesArea { id: string; code: string; nameEn: string; nameAr: string; active: boolean; pharmacyCount: number }
export type SalesAreaInput = Pick<SalesArea, 'code' | 'nameEn' | 'nameAr' | 'active'>;

export interface PharmacyAssignment {
  pharmacyId: string;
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

/** Only the fields that are present change. */
export interface BulkAssign { pharmacyIds: string[]; salesAreaId?: string; teleSalesId?: string; salesRepId?: string }

export interface AssignmentFilters { search: string; salesAreaId: string; unassigned: boolean }

/** Null when the area can be saved. Keys are i18n keys. */
export function validateArea(i: SalesAreaInput): string | null {
  if (!i.code.trim() || i.code.trim().length > 40) return 'salesAreas.err.code';
  if (!i.nameEn.trim() || !i.nameAr.trim() || i.nameEn.length > 200 || i.nameAr.length > 200) return 'salesAreas.err.name';
  return null;
}

export function bulkBody(pharmacyIds: string[], salesAreaId: string, teleSalesId: string, salesRepId: string): BulkAssign | null {
  if (pharmacyIds.length === 0 || !(salesAreaId || teleSalesId || salesRepId)) return null;
  return { pharmacyIds, ...(salesAreaId && { salesAreaId }), ...(teleSalesId && { teleSalesId }), ...(salesRepId && { salesRepId }) };
}

@Injectable({ providedIn: 'root' })
export class SalesAreasApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/sales-areas`;

  areas(): Observable<SalesArea[]> { return this.http.get<SalesArea[]>(this.root); }
  create(i: SalesAreaInput): Observable<SalesArea> { return this.http.post<SalesArea>(this.root, i); }
  update(id: string, i: SalesAreaInput): Observable<SalesArea> { return this.http.put<SalesArea>(`${this.root}/${id}`, i); }
  staff(): Observable<SalesStaff> { return this.http.get<SalesStaff>(`${this.root}/staff`); }
  pharmacies(f: AssignmentFilters, skip: number, take: number): Observable<AssignmentPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.search.trim()) p = p.set('search', f.search.trim());
    if (f.salesAreaId) p = p.set('salesAreaId', f.salesAreaId);
    if (f.unassigned) p = p.set('unassigned', true);
    return this.http.get<AssignmentPage>(`${this.root}/pharmacies`, { params: p });
  }
  assign(body: BulkAssign): Observable<{ updated: number }> { return this.http.put<{ updated: number }>(`${this.root}/pharmacies`, body); }
}
