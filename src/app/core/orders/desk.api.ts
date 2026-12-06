import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { Order, PaymentMethod } from './orders.api';

export interface DeskOrderSummary {
  id: string;
  orderNo: number;
  status: string;
  paymentMethod: PaymentMethod;
  net: number;
  createdAt: string;
  parentOrderId: string | null;
  placedByRep: boolean;
  lineCount: number;
  pharmacyId: string;
  pharmacyName: string;
  areaId: string | null;
}

export interface DeskOrderPage {
  items: DeskOrderSummary[];
  total: number;
}

export interface DeskTimelineEntry {
  fromStatus: string | null;
  toStatus: string;
  at: string;
  changedBy: string | null;
  reason: string | null;
}

export interface DeskOrder {
  order: Order;
  pharmacyName: string;
  areaId: string | null;
  timeline: DeskTimelineEntry[];
}

export interface QuantityEdit {
  productId: string;
  qty: number;
}

export interface DeskQuery {
  status?: string | null;
  orderNo?: number | null;
  skip: number;
  take: number;
}

/** What tele sales may do to an order in each status. The server enforces the same rules and answers 409 when the order moved first. */
export function deskActions(status: string): { edit: boolean; accept: boolean; reject: boolean; cancel: boolean } {
  return {
    edit: status === 'requested',
    accept: status === 'requested',
    reject: status === 'requested' || status === 'awaiting',
    cancel: status === 'preorder' || status === 'requested' || status === 'awaiting',
  };
}

@Injectable({ providedIn: 'root' })
export class DeskApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/desk/orders`;

  list(q: DeskQuery): Observable<DeskOrderPage> {
    let params = new HttpParams().set('skip', q.skip).set('take', q.take);
    if (q.status) params = params.set('status', q.status);
    if (q.orderNo) params = params.set('orderNo', q.orderNo);
    return this.http.get<DeskOrderPage>(this.root, { params });
  }

  get(id: string): Observable<DeskOrder> {
    return this.http.get<DeskOrder>(`${this.root}/${id}`);
  }

  editQuantities(id: string, reason: string, lines: QuantityEdit[]): Observable<DeskOrder> {
    return this.http.put<DeskOrder>(`${this.root}/${id}/quantities`, { reason, lines });
  }

  accept(id: string): Observable<DeskOrder> {
    return this.http.post<DeskOrder>(`${this.root}/${id}/accept`, {});
  }

  reject(id: string, reason: string): Observable<DeskOrder> {
    return this.http.post<DeskOrder>(`${this.root}/${id}/reject`, { reason });
  }

  cancel(id: string, reason: string | null): Observable<DeskOrder> {
    return this.http.post<DeskOrder>(`${this.root}/${id}/cancel`, { reason });
  }
}
