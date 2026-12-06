import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export type PaymentMethod = 'cash' | 'credit';

/** The client sends only what the pharmacy chose. Prices, discounts and totals are always worked out by the server. */
export interface CartLineInput {
  productId: string;
  qty: number;
}

export interface PlaceOrderRequest {
  paymentMethod: PaymentMethod;
  lines: CartLineInput[];
  pointsToUse: number;
  note: string | null;
  /** Made once per checkout, so a second tap or a retry returns the same order instead of a new one. */
  clientOrderId: string;
}

export interface PricedLine {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  qty: number;
  unitPrice: number;
  productDiscountPct: number;
  unitNetPrice: number;
  lineGross: number;
  lineNet: number;
}

export interface PriceBreakdown {
  lines: PricedLine[];
  gross: number;
  productDiscount: number;
  subtotal: number;
  cashDiscountPct: number;
  cashDiscount: number;
  pointsUsed: number;
  pointsValue: number;
  net: number;
  canAskSpecialDiscount: boolean;
}

export interface PlannedOrder {
  status: 'requested' | 'preorder';
  price: PriceBreakdown;
}

/** What the server would create for this cart: an order to fulfil now and, if part is out of stock, a pre-order. */
export interface OrderPlan {
  main: PlannedOrder | null;
  preOrder: PlannedOrder | null;
}

export interface OrderLine {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  qtyRequested: number;
  qtyAccepted: number | null;
  unitPrice: number;
  productDiscountPct: number;
  unitNetPrice: number;
}

export interface Order {
  id: string;
  orderNo: number;
  pharmacyId: string;
  status: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  parentOrderId: string | null;
  gross: number;
  productDiscount: number;
  cashDiscountPct: number;
  cashDiscount: number;
  specialDiscount: number;
  pointsUsed: number;
  pointsValue: number;
  net: number;
  createdAt: string;
  lines: OrderLine[];
}

export const ORDER_STATUSES = ['preorder', 'requested', 'awaiting', 'accepted', 'preparing', 'ontheway', 'delivered', 'cancelled', 'rejected'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** A pharmacy may cancel only before the order is accepted. The server enforces the same rule. */
export const CANCELLABLE: readonly string[] = ['preorder', 'requested', 'awaiting'];
export const canCancel = (status: string): boolean => CANCELLABLE.includes(status);

export interface OrderSummary {
  id: string;
  orderNo: number;
  status: string;
  paymentMethod: PaymentMethod;
  net: number;
  createdAt: string;
  parentOrderId: string | null;
  placedByRep: boolean;
  lineCount: number;
}

export interface OrderPage {
  items: OrderSummary[];
  total: number;
}

/** One step of the order's history, in the order it happened. `byPharmacy` is false for steps taken by our staff. */
export interface TimelineEntry {
  fromStatus: string | null;
  toStatus: string;
  at: string;
  byPharmacy: boolean;
  reason: string | null;
}

export interface SavedCart {
  id: string;
  name: string;
  lines: CartLineInput[];
  updatedAt: string;
}

export interface CartLineView {
  productId: string;
  qty: number;
  code: string;
  nameEn: string;
  nameAr: string;
  unitPrice: number;
  unitNetPrice: number;
  preOrder: boolean;
}

/** A saved cart or a reorder at today's prices; `unavailable` are products that can no longer be ordered. */
export interface CartView {
  id: string | null;
  name: string | null;
  lines: CartLineView[];
  unavailable: string[];
}

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly root = inject(AppConfigService).value.apiBaseUrl;

  quote(r: Omit<PlaceOrderRequest, 'clientOrderId'>): Observable<OrderPlan> {
    return this.http.post<OrderPlan>(`${this.root}/orders/quote`, r);
  }

  place(r: PlaceOrderRequest): Observable<Order[]> {
    return this.http.post<Order[]>(`${this.root}/orders`, r);
  }

  list(q: { status?: string | null; skip: number; take: number }): Observable<OrderPage> {
    let params = new HttpParams().set('skip', q.skip).set('take', q.take);
    if (q.status) params = params.set('status', q.status);
    return this.http.get<OrderPage>(`${this.root}/orders`, { params });
  }

  get(id: string): Observable<Order> {
    return this.http.get<Order>(`${this.root}/orders/${id}`);
  }

  timeline(id: string): Observable<TimelineEntry[]> {
    return this.http.get<TimelineEntry[]>(`${this.root}/orders/${id}/timeline`);
  }

  cancel(id: string, reason: string | null): Observable<Order> {
    return this.http.post<Order>(`${this.root}/orders/${id}/cancel`, { reason });
  }

  /** The same products again at today's prices; products that can no longer be ordered come back in `unavailable`. */
  reorder(id: string): Observable<CartView> {
    return this.http.post<CartView>(`${this.root}/orders/${id}/reorder`, {});
  }

  listCarts(): Observable<SavedCart[]> {
    return this.http.get<SavedCart[]>(`${this.root}/saved-carts`, { params: new HttpParams() });
  }

  getCart(id: string): Observable<CartView> {
    return this.http.get<CartView>(`${this.root}/saved-carts/${id}`);
  }

  createCart(name: string, lines: CartLineInput[]): Observable<CartView> {
    return this.http.post<CartView>(`${this.root}/saved-carts`, { name, lines });
  }

  deleteCart(id: string): Observable<void> {
    return this.http.delete<void>(`${this.root}/saved-carts/${id}`);
  }
}
