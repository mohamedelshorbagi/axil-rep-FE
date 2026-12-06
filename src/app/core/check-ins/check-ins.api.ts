import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/**
 * Sales rep delivery check-ins for the supervisor (W-45). The backend part does not exist yet:
 * these shapes are the front end's proposal and are served only by mock-api/.
 * The server decides what is flagged (the zone is company configuration); the screen only shows it.
 */
export interface CheckIn {
  id: string;
  repId: string;
  repName: string;
  pharmacyName: string;
  orderNo: number;
  at: string;
  distanceMeters: number;
  farFromPharmacy: boolean;
  mockLocation: boolean;
  reason: string | null;
}
export interface CheckInPage { items: CheckIn[]; total: number }
export interface CheckInRep { id: string; fullName: string }
export interface CheckInFilters { repId: string; from: string; to: string; flaggedOnly: boolean }

export const isFlagged = (c: CheckIn): boolean => c.farFromPharmacy || c.mockLocation;

@Injectable({ providedIn: 'root' })
export class CheckInsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/check-ins`;

  list(f: CheckInFilters, skip: number, take: number): Observable<CheckInPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.repId) p = p.set('repId', f.repId);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.flaggedOnly) p = p.set('flaggedOnly', true);
    return this.http.get<CheckInPage>(this.root, { params: p });
  }
  reps(): Observable<CheckInRep[]> { return this.http.get<CheckInRep[]>(`${this.root}/reps`); }
}
