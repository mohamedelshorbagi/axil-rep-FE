import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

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

/** The backend has no list of delivery reps, so the filter offers the reps seen in the results so far. */
export function addReps(known: RepOption[], seen: Delivery[]): RepOption[] {
  const byId = new Map(known.map((r) => [r.id, r]));
  for (const d of seen) byId.set(d.assignedTo, { id: d.assignedTo, fullName: d.repName });
  return [...byId.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
}

@Injectable({ providedIn: 'root' })
export class CheckInsApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/deliveries`;

  list(f: CheckInFilters, skip: number, take: number): Observable<DeliveryPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (f.repId) p = p.set('repId', f.repId);
    if (f.from) p = p.set('from', f.from);
    if (f.to) p = p.set('to', f.to);
    if (f.flaggedOnly) p = p.set('flagged', true);
    return this.http.get<DeliveryPage>(this.root, { params: p });
  }
  detail(id: string): Observable<DeliveryDetail> { return this.http.get<DeliveryDetail>(`${this.root}/${id}`); }
}
