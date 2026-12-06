import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { DeskOrderPage } from '../orders/desk.api';
import { Order } from '../orders/orders.api';

export const MAX_REASON = 500;
export const WAREHOUSE_STATUSES = ['accepted', 'preparing', 'ontheway', 'delivered'] as const;

export interface PickPart { batchId: string; batchNo: string; expiryDate: string; units: number }
export interface PickLine { productId: string; code: string; nameEn: string; nameAr: string; qty: number; held: number; parts: PickPart[]; covered: boolean }
export interface PickPlan { order: Order; pharmacyName: string; lines: PickLine[]; canDispatch: boolean; deliveryRepId: string | null }
export interface ShortPickResult { plan: PickPlan; preorderId: string | null }
export interface DeliveryRep { id: string; fullName: string; phone: string | null }

/** Lines whose qty the user lowered, as the server wants them. Empty when nothing changed. */
export function shortLines(plan: PickPlan, sendQty: Record<string, number | null>): { productId: string; qty: number }[] {
  return plan.lines
    .filter((l) => sendQty[l.productId] != null && sendQty[l.productId] !== l.qty)
    .map((l) => ({ productId: l.productId, qty: sendQty[l.productId] as number }));
}

/** Null when the lowered quantities and the reason are acceptable. Keys are i18n keys. */
export function validateShortPick(plan: PickPlan, sendQty: Record<string, number | null>, reason: string): string | null {
  const changed = shortLines(plan, sendQty);
  if (changed.length === 0) return 'fulfil.err.nothing';
  for (const c of changed) {
    const line = plan.lines.find((l) => l.productId === c.productId)!;
    if (!Number.isInteger(c.qty) || c.qty < 0 || c.qty > line.qty) return 'fulfil.err.qty';
  }
  if (!reason.trim()) return 'fulfil.err.reason';
  if (reason.trim().length > MAX_REASON) return 'fulfil.err.reasonLong';
  return null;
}

/** A line is short when the batches cannot cover what must be sent. */
export const isShort = (l: PickLine): boolean => !l.covered;

@Injectable({ providedIn: 'root' })
export class FulfilmentApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  queue(status: string, skip: number, take: number): Observable<DeskOrderPage> {
    return this.http.get<DeskOrderPage>(`${this.base}/fulfilment/orders`, { params: new HttpParams().set('status', status).set('skip', skip).set('take', take) });
  }
  plan(id: string): Observable<PickPlan> { return this.http.get<PickPlan>(`${this.base}/fulfilment/orders/${id}`); }
  prepare(id: string): Observable<PickPlan> { return this.http.post<PickPlan>(`${this.base}/fulfilment/orders/${id}/prepare`, {}); }
  shortPick(id: string, lines: { productId: string; qty: number }[], reason: string): Observable<ShortPickResult> {
    return this.http.post<ShortPickResult>(`${this.base}/fulfilment/orders/${id}/short-pick`, { lines, reason: reason.trim() });
  }
  dispatch(id: string, deliveryRepId: string): Observable<PickPlan> { return this.http.post<PickPlan>(`${this.base}/fulfilment/orders/${id}/dispatch`, { deliveryRepId }); }
  deliveryReps(): Observable<DeliveryRep[]> { return this.http.get<DeliveryRep[]>(`${this.base}/fulfilment/delivery-reps`); }
}
