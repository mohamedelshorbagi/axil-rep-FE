import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const SUGGESTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const SUGGESTION_TYPES = ['doctor', 'pharmacy'] as const;
export const MAX_REASON = 500;

export type FieldChange = { from: unknown; to: unknown };
export interface Suggestion {
  id: string; entityType: string; entityId: string; entityName: string; changes: Record<string, FieldChange>; note: string | null;
  proposedBy: string; proposedByName: string; status: string; reviewedBy: string | null; reviewedAt: string | null; rejectReason: string | null; createdAt: string;
}
export interface SuggestionPage { items: Suggestion[]; total: number }

/** The fields a suggestion changes, in the order the server sent them, as text the reviewer can read. */
export function changeRows(s: Suggestion): { field: string; from: string; to: string }[] {
  const show = (v: unknown): string => (v === null || v === undefined || v === '' ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v));
  return Object.entries(s.changes ?? {}).map(([field, c]) => ({ field, from: show(c?.from), to: show(c?.to) }));
}

/** Null when the reason is fine for the decision; rejecting needs one. Keys are i18n keys. */
export function validateReview(approve: boolean, reason: string): string | null {
  const r = reason.trim();
  if (!approve && !r) return 'suggest.err.reason';
  if (r.length > MAX_REASON) return 'suggest.err.reasonLong';
  return null;
}

@Injectable({ providedIn: 'root' })
export class SuggestionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  list(status: string, entityType: string, skip: number, take: number): Observable<SuggestionPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    if (entityType) p = p.set('entityType', entityType);
    return this.http.get<SuggestionPage>(`${this.base}/master-data/suggestions`, { params: p });
  }
  review(id: string, approve: boolean, reason: string): Observable<Suggestion> {
    return this.http.post<Suggestion>(`${this.base}/master-data/suggestions/${id}/review`, { approve, reason: reason.trim() || null });
  }
}
