import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { Order } from './orders.api';

export const SPECIAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const SPECIAL_KINDS = ['percent', 'egp'] as const;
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

export const MAX_NOTE = 500;
const round2 = (v: number): number => Math.round((v + Number.EPSILON) * 100) / 100;

/** What a special discount is taken from: the order after the product and cash discounts. The server uses the same base. */
export function decisionBase(o: Pick<Order, 'gross' | 'productDiscount' | 'cashDiscount'>): number {
  return round2(o.gross - o.productDiscount - o.cashDiscount);
}

/** The EGP amount a decision takes off, rounded to 2 decimals. */
export function discountAmount(kind: string | null, value: number | null, base: number): number {
  if (value === null || !(value > 0)) return 0;
  return kind === 'percent' ? round2((base * value) / 100) : kind === 'egp' ? round2(value) : 0;
}

/** Translation key of what is wrong with an approval, or null when it can be sent. Mirrors the server rules. */
export function validateDecision(kind: string | null, value: number | null, order: Pick<Order, 'gross' | 'productDiscount' | 'cashDiscount' | 'pointsValue'>): string | null {
  if (kind !== 'percent' && kind !== 'egp') return 'special.err.kind';
  if (value === null || !(value > 0)) return 'special.err.value';
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return 'special.err.decimals';
  if (kind === 'percent' && value > 100) return 'special.err.percent';
  const base = decisionBase(order);
  const amount = discountAmount(kind, value, base);
  if (amount > base) return 'special.err.tooMuch';
  if (round2(base - amount - order.pointsValue) < 0) return 'special.err.points';
  return null;
}

@Injectable({ providedIn: 'root' })
export class SpecialDiscountApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  status(orderId: string): Observable<SpecialDiscountStatusView> {
    return this.http.get<SpecialDiscountStatusView>(`${this.base}/orders/${orderId}/special-discount`);
  }

  ask(orderId: string, note: string | null): Observable<SpecialDiscountStatusView> {
    return this.http.post<SpecialDiscountStatusView>(`${this.base}/orders/${orderId}/special-discount`, { note });
  }

  list(status: string | null, skip: number, take: number): Observable<SpecialDiscountPage> {
    let params = new HttpParams().set('skip', skip).set('take', take);
    if (status) params = params.set('status', status);
    return this.http.get<SpecialDiscountPage>(`${this.base}/special-discounts`, { params });
  }

  get(orderId: string): Observable<SpecialDiscountDetail> {
    return this.http.get<SpecialDiscountDetail>(`${this.base}/special-discounts/${orderId}`);
  }

  approve(orderId: string, kind: string, value: number): Observable<SpecialDiscountDetail> {
    return this.http.post<SpecialDiscountDetail>(`${this.base}/special-discounts/${orderId}/approve`, { kind, value });
  }

  reject(orderId: string, reason: string): Observable<SpecialDiscountDetail> {
    return this.http.post<SpecialDiscountDetail>(`${this.base}/special-discounts/${orderId}/reject`, { reason });
  }
}
