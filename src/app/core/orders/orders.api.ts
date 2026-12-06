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
