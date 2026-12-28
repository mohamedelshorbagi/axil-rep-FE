import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/**
 * Medical rep visits, from the backend's /visits. The server scopes the list (a manager sees the reps of their
 * areas, a rep only their own visits), measures the distance and decides whether a check-in is inside the zone.
 */
export type VisitStatus = 'checked_in' | 'completed';
export interface Visit {
  id: string;
  repId: string;
  repName: string;
  doctorName: string | null;
  pharmacyName: string | null;
  status: VisitStatus;
  /** Empty on a manager's own visit, which is marked done without GPS. */
  latitude: number | null;
  longitude: number | null;
  distanceM: number | null;
  withinZone: boolean | null;
  /** The people who joined besides the owner; visitType is how many went: 1 single, 2 double, 3 triple. */
  participants?: { userId: string; name: string }[];
  visitType?: number;
  reason: string | null;
  mockLocation: boolean;
  createdAt: string;
  completedAt: string | null;
  signatureFileId: string | null;
}
export interface VisitPage { items: Visit[]; total: number }
export interface VisitDetail {
  visit: Visit;
  report: { notes: string | null; nextAction: string | null; nextVisitDate: string | null } | null;
  samples: { id: string; code: string; nameEn: string; nameAr: string; units: number }[];
  voiceNotes: { id: string; fileId: string; durationS: number | null; transcript: string | null; createdAt: string }[];
}
export interface VisitFilters { status: VisitStatus | ''; repId: string; from: string; to: string; flaggedOnly: boolean }
export interface RepOption { id: string; fullName: string }

export const isFlagged = (v: Visit): boolean => v.withinZone === false || v.mockLocation;

export const visitMapUrl = (v: Visit): string =>
  `https://www.openstreetmap.org/?mlat=${v.latitude}&mlon=${v.longitude}#map=17/${v.latitude}/${v.longitude}`;

/** The backend has no list of medical reps, so the filter offers the reps seen in the results so far. */
export function addReps(known: RepOption[], seen: Visit[]): RepOption[] {
  const byId = new Map(known.map((r) => [r.id, r]));
  for (const v of seen) byId.set(v.repId, { id: v.repId, fullName: v.repName });
  return [...byId.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
}

@Injectable({ providedIn: 'root' })
export class VisitsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/visits`;

  list(f: VisitFilters, skip: number, take: number): Observable<VisitPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.status) p = p.set('status', f.status);
    if (f.repId) p = p.set('repId', f.repId);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.flaggedOnly) p = p.set('flagged', true);
    return this.http.get<VisitPage>(this.root, { params: p });
  }
  detail(id: string): Observable<VisitDetail> { return this.http.get<VisitDetail>(`${this.root}/${id}`); }
}
