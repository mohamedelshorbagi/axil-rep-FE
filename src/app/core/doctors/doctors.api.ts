import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const MAX_TEXT = 200;
export const MAX_REASON = 500;
/** ISO weekdays, as the server stores them. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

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

export const emptyInput = (): DoctorInput => ({
  code: null, fullName: '', title: null, specialtyId: null, classId: null, areaId: null, phone: null, clinicAddress: null, latitude: null, longitude: null,
  patientsPerWeek: null, isPrescriber: false, visitDays: null, visitFrom: null, visitTo: null, active: true,
});

export const toInput = (d: Doctor): DoctorInput => ({
  code: d.code, fullName: d.fullName, title: d.title, specialtyId: d.specialtyId, classId: d.classId, areaId: d.areaId, phone: d.phone, clinicAddress: d.clinicAddress,
  latitude: d.latitude, longitude: d.longitude, patientsPerWeek: d.patientsPerWeek, isPrescriber: d.isPrescriber, visitDays: d.visitDays, visitFrom: d.visitFrom, visitTo: d.visitTo, active: d.active,
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Null when the form can be sent. Keys are i18n keys. Mirrors the server's checks. */
export function validateDoctor(i: DoctorInput): string | null {
  const name = (i.fullName ?? '').trim();
  if (!name || name.length > MAX_TEXT) return 'doctors.err.name';
  if ((i.code ?? '').trim().length > 40) return 'doctors.err.code';
  if ([i.title, i.phone, i.clinicAddress].some((s) => (s ?? '').trim().length > MAX_TEXT)) return 'doctors.err.long';
  if (i.patientsPerWeek !== null && (!Number.isInteger(i.patientsPerWeek) || i.patientsPerWeek < 0 || i.patientsPerWeek > 100_000)) return 'doctors.err.patients';
  if ((i.latitude === null) !== (i.longitude === null)) return 'doctors.err.position';
  if ((i.latitude !== null && (i.latitude < -90 || i.latitude > 90)) || (i.longitude !== null && (i.longitude < -180 || i.longitude > 180))) return 'doctors.err.positionRange';
  const from = i.visitFrom || null; const to = i.visitTo || null;
  if ((from === null) !== (to === null)) return 'doctors.err.window';
  if (from !== null && to !== null && (!TIME.test(from) || !TIME.test(to) || from >= to)) return 'doctors.err.windowOrder';
  return null;
}

/** The form's empty strings become null, text is trimmed and the weekdays sorted, so the server gets clean values. */
export function cleanInput(i: DoctorInput): DoctorInput {
  const t = (s: string | null) => (s ?? '').trim() || null;
  return {
    ...i, code: t(i.code), fullName: (i.fullName ?? '').trim(), title: t(i.title), phone: t(i.phone), clinicAddress: t(i.clinicAddress),
    visitFrom: i.visitFrom || null, visitTo: i.visitTo || null, visitDays: i.visitDays && i.visitDays.length > 0 ? [...new Set(i.visitDays)].sort((a, b) => a - b) : null,
  };
}

export function validateAssign(reason: string): string | null {
  return reason.trim().length > MAX_REASON ? 'doctors.err.reasonLong' : null;
}

@Injectable({ providedIn: 'root' })
export class DoctorsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  list(f: DoctorFilters, skip: number, take: number): Observable<DoctorPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.search.trim()) p = p.set('search', f.search.trim());
    if (f.areaId) p = p.set('areaId', f.areaId);
    if (f.specialtyId) p = p.set('specialtyId', f.specialtyId);
    if (f.classId) p = p.set('classId', f.classId);
    if (f.repId) p = p.set('repId', f.repId);
    if (f.unassigned) p = p.set('unassigned', true);
    if (f.includeInactive) p = p.set('includeInactive', true);
    return this.http.get<DoctorPage>(`${this.base}/doctors`, { params: p });
  }
  create(i: DoctorInput): Observable<Doctor> { return this.http.post<Doctor>(`${this.base}/doctors`, i); }
  update(id: string, i: DoctorInput): Observable<Doctor> { return this.http.put<Doctor>(`${this.base}/doctors/${id}`, i); }
  pharmacies(id: string): Observable<LinkedPharmacy[]> { return this.http.get<LinkedPharmacy[]>(`${this.base}/doctors/${id}/pharmacies`); }
  link(id: string, pharmacyId: string): Observable<LinkedPharmacy[]> { return this.http.post<LinkedPharmacy[]>(`${this.base}/doctors/${id}/pharmacies`, { pharmacyId }); }
  unlink(id: string, pharmacyId: string): Observable<LinkedPharmacy[]> { return this.http.delete<LinkedPharmacy[]>(`${this.base}/doctors/${id}/pharmacies/${pharmacyId}`); }
  assign(id: string, repId: string | null, reason: string): Observable<Doctor> { return this.http.put<Doctor>(`${this.base}/doctors/${id}/rep`, { repId, reason: reason.trim() || null }); }
  history(id: string): Observable<AssignmentEntry[]> { return this.http.get<AssignmentEntry[]>(`${this.base}/doctors/${id}/assignments`); }
  reps(): Observable<RepOption[]> { return this.http.get<RepOption[]>(`${this.base}/doctors/lookups/reps`); }
  searchPharmacies(search: string): Observable<PharmacyOption[]> {
    return this.http.get<PharmacyOption[]>(`${this.base}/doctors/lookups/pharmacies`, { params: new HttpParams().set('search', search.trim()) });
  }
  repAreas(repId: string): Observable<string[]> { return this.http.get<string[]>(`${this.base}/reps/${repId}/areas`); }
  setRepAreas(repId: string, areaIds: string[]): Observable<string[]> { return this.http.put<string[]>(`${this.base}/reps/${repId}/areas`, { areaIds }); }
}
