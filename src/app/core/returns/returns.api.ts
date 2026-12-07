import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const RETURN_STATUSES = ['submitted', 'approved', 'rejected', 'received'] as const;
export const MAX_QTY = 100_000;
export const MAX_NOTE = 500;
export const MAX_BATCH = 100;
export const MAX_LINES = 50;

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

/** Null when the draft can be sent; otherwise an i18n key. Expired or soon-expiring stock is what is returned, so the date is required but not checked against today. */
export function validateReturn(lines: DraftReturnLine[], note: string): string | null {
  if (lines.length === 0) return 'returns.err.none';
  if (lines.length > MAX_LINES) return 'returns.err.many';
  if (note.trim().length > MAX_NOTE) return 'returns.err.noteLong';
  const seen = new Set<string>();
  for (const l of lines) {
    if (l.quantity === null || !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QTY) return 'returns.err.qty';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.expiryDate)) return 'returns.err.expiry';
    if (l.batchNo.trim().length > MAX_BATCH) return 'returns.err.batch';
    const key = `${l.productId}|${l.batchNo.trim().toLowerCase()}`;
    if (seen.has(key)) return 'returns.err.dup';
    seen.add(key);
  }
  return null;
}

export const toInputs = (lines: DraftReturnLine[]): ReturnLineInput[] =>
  lines.map((l) => ({ productId: l.productId, quantity: l.quantity as number, expiryDate: l.expiryDate, batchNo: l.batchNo.trim() || null }));

/** The replacement quantity per line the desk will send. Empty or untouched lines send nothing, so the server replaces the same product and quantity; 0 means no replacement. */
export function replacementChoices(view: ReturnView, qty: Record<string, number | null>): { lineId: string; quantity: number }[] {
  return view.lines.filter((l) => qty[l.id] != null && qty[l.id] !== l.quantity).map((l) => ({ lineId: l.id, quantity: qty[l.id] as number }));
}

/** Null when the replacement quantities are whole numbers from 0 up; otherwise an i18n key. */
export function validateReplacements(view: ReturnView, qty: Record<string, number | null>): string | null {
  for (const l of view.lines) { const q = qty[l.id]; if (q != null && (!Number.isInteger(q) || q < 0 || q > MAX_QTY)) return 'returns.err.replacement'; }
  return null;
}

/** Null when rejecting has a reason that is not too long. */
export function validateRejection(reason: string): string | null {
  const r = reason.trim();
  return !r ? 'returns.err.reason' : r.length > MAX_NOTE ? 'returns.err.reasonLong' : null;
}

@Injectable({ providedIn: 'root' })
export class ReturnsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  submit(lines: ReturnLineInput[], note: string): Observable<ReturnView> { return this.http.post<ReturnView>(`${this.base}/returns`, { note: note.trim() || null, lines }); }
  mine(status: string, skip: number, take: number): Observable<ReturnPage> { return this.http.get<ReturnPage>(`${this.base}/returns`, { params: this.params(status, skip, take) }); }
  get(id: string): Observable<ReturnView> { return this.http.get<ReturnView>(`${this.base}/returns/${id}`); }
  desk(status: string, skip: number, take: number): Observable<ReturnPage> { return this.http.get<ReturnPage>(`${this.base}/desk/returns`, { params: this.params(status, skip, take) }); }
  deskGet(id: string): Observable<ReturnView> { return this.http.get<ReturnView>(`${this.base}/desk/returns/${id}`); }
  approve(id: string, replacements: { lineId: string; quantity: number }[]): Observable<ReturnView> {
    return this.http.post<ReturnView>(`${this.base}/desk/returns/${id}/decision`, { approve: true, replacements });
  }
  reject(id: string, reason: string): Observable<ReturnView> { return this.http.post<ReturnView>(`${this.base}/desk/returns/${id}/decision`, { approve: false, reason: reason.trim() }); }

  private params(status: string, skip: number, take: number): HttpParams {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    return p;
  }
}
