import { Injectable, computed, signal } from '@angular/core';
import { Product } from '../catalog/catalog.api';
import { CartLineInput } from './orders.api';

export interface CartItem {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  qty: number;
}

export const MAX_QTY = 10_000;
const KEY = 'axil.cart';

/** The pharmacy's current cart. It keeps only product ids and quantities; every price shown comes from the server quote. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly state = signal<CartItem[]>(this.read());

  readonly items = this.state.asReadonly();
  readonly count = computed(() => this.state().length);
  readonly lines = computed<CartLineInput[]>(() => this.state().map((i) => ({ productId: i.productId, qty: i.qty })));

  add(p: Pick<Product, 'id' | 'code' | 'nameEn' | 'nameAr'>, qty = 1): void {
    const list = this.state();
    const have = list.find((i) => i.productId === p.id);
    this.set(
      have
        ? list.map((i) => (i.productId === p.id ? { ...i, qty: this.clamp(i.qty + qty) } : i))
        : [...list, { productId: p.id, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, qty: this.clamp(qty) }],
    );
  }

  setQty(productId: string, qty: number): void {
    this.set(this.state().map((i) => (i.productId === productId ? { ...i, qty: this.clamp(qty) } : i)));
  }

  remove(productId: string): void {
    this.set(this.state().filter((i) => i.productId !== productId));
  }

  clear(): void {
    this.set([]);
  }

  /** Replaces the cart, for example with a saved cart or a reorder. */
  replace(items: CartItem[]): void {
    this.set(items.map((i) => ({ ...i, qty: this.clamp(i.qty) })));
  }

  private clamp(qty: number): number {
    const n = Math.floor(Number(qty));
    return Number.isFinite(n) ? Math.min(MAX_QTY, Math.max(1, n)) : 1;
  }

  private set(items: CartItem[]): void {
    this.state.set(items);
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      // the cart still works for this visit
    }
  }

  private read(): CartItem[] {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      return Array.isArray(raw)
        ? raw.filter((i): i is CartItem => typeof i?.productId === 'string' && Number.isInteger(i?.qty) && i.qty >= 1 && i.qty <= MAX_QTY)
        : [];
    } catch {
      return [];
    }
  }
}
