import { EmptyState, ErrorState } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Subject, Subscription, catchError, map, of, switchMap } from 'rxjs';
import { AdminApi, MasterItem } from '../../../core/admin/admin.api';
import { CatalogApi, Product } from '../../../core/catalog/catalog.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { CartService, MAX_QTY } from '../../../core/orders/cart.service';
import { Order, OrderPlan, OrdersApi, PaymentMethod, SavedCart } from '../../../core/orders/orders.api';
import { serverMessage } from '../../admin/user-form';

const PAGE_SIZE = 12;
export const MAX_NOTE = 500;
export const MAX_CART_NAME = 80;

/** Translation key of what is wrong with a saved cart name, or null when it can be sent. Mirrors the server rule. */
export function validateCartName(name: string): string | null {
  const n = name.trim();
  if (!n) return 'cart.err.nameRequired';
  return n.length > MAX_CART_NAME ? 'cart.err.nameLong' : null;
}

/** A pharmacy's shop: browse the catalog, fill a cart, see the server's price, place the order, keep saved carts. */
@Component({
  selector: 'app-shop',
  imports: [FormsModule, NgTemplateOutlet, Button, InputNumber, InputText, Message, Paginator, Select, Tag, Textarea, TPipe, EmptyState, ErrorState],
  templateUrl: './shop.html',
  styleUrl: './shop.scss',
})
export class Shop implements OnInit, OnDestroy {
  private readonly catalog = inject(CatalogApi);
  private readonly admin = inject(AdminApi);
  private readonly orders = inject(OrdersApi);
  private readonly i18n = inject(I18nService);
  protected readonly cart = inject(CartService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxQty = MAX_QTY;
  protected readonly maxNote = MAX_NOTE;
  protected readonly maxName = MAX_CART_NAME;
  protected readonly lang = this.i18n.lang;

  protected readonly products = signal<Product[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly lines = signal<MasterItem[]>([]);
  protected readonly loadFailed = signal(false);
  protected readonly plan = signal<OrderPlan | null>(null);
  protected readonly quoteError = signal<string | null>(null);
  protected readonly placing = signal(false);
  protected readonly placed = signal<Order[] | null>(null);
  protected readonly carts = signal<SavedCart[]>([]);
  protected readonly notice = signal<{ severity: 'success' | 'error' | 'warn'; text: string } | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected search = '';
  protected lineId: string | null = null;
  protected payment: PaymentMethod = 'cash';
  protected points = 0;
  protected note = '';
  protected saveName = '';
  private clientOrderId: string | null = null;

  protected readonly lineLabelField = computed(() => (this.i18n.lang() === 'ar' ? 'nameAr' : 'nameEn'));
  protected readonly payOptions = computed<{ label: string; value: PaymentMethod }[]>(() => [
    { label: this.i18n.t('cart.cash'), value: 'cash' },
    { label: this.i18n.t('cart.credit'), value: 'credit' },
  ]);

  private readonly refresh$ = new Subject<void>();
  private sub?: Subscription;

  ngOnInit(): void {
    // a newer quote request cancels the one still running, so a slow answer can never overwrite a fresh one
    this.sub = this.refresh$
      .pipe(
        switchMap(() =>
          this.orders.quote({ paymentMethod: this.payment, lines: this.cart.lines(), pointsToUse: this.points ?? 0, note: null }).pipe(
            map((plan) => ({ plan, error: null as unknown })),
            catchError((error: unknown) => of({ plan: null, error })),
          ),
        ),
      )
      .subscribe((r) => {
        this.plan.set(r.plan);
        this.quoteError.set(r.plan ? null : (serverMessage(r.error) ?? this.i18n.t('cart.err.quote')));
      });
    this.loadProducts();
    this.admin.listMaster('product-lines', false).subscribe({ next: (l) => this.lines.set(l), error: () => undefined });
    this.loadCarts();
    this.requote();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  protected isText = (s: string | null): s is string => !!s;
  protected name = (p: Product) => (this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn);
  protected money = (v: number) => v.toFixed(2);

  reload(): void {
    this.first.set(0);
    this.loadProducts();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.loadProducts();
  }

  private loadProducts(): void {
    this.catalog.list({ lineId: this.lineId, search: this.search, skip: this.first(), take: PAGE_SIZE }).subscribe({
      next: (r) => { this.products.set(r.items); this.total.set(r.total); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  add(p: Product): void {
    this.cart.add(p);
    this.changed();
  }

  setQty(id: string, qty: number | null): void {
    this.cart.setQty(id, qty ?? 1);
    this.changed();
  }

  remove(id: string): void {
    this.cart.remove(id);
    this.changed();
  }

  /** The unit price after the product discount, as the server quoted it for this cart. */
  protected unitNet(productId: string): number | null {
    const p = this.plan();
    const line = [...(p?.main?.price.lines ?? []), ...(p?.preOrder?.price.lines ?? [])].find((l) => l.productId === productId);
    return line ? line.unitNetPrice : null;
  }

  /** Anything that changes the order starts a new checkout id and asks the server for the price again. */
  protected changed(): void {
    this.resetId();
    this.requote();
  }

  protected resetId(): void {
    this.clientOrderId = null;
  }

  private requote(): void {
    if (this.cart.count() === 0) {
      this.plan.set(null);
      this.quoteError.set(null);
      return;
    }
    this.refresh$.next();
  }

  place(): void {
    if (this.placing() || !this.plan()) return;
    this.clientOrderId ??= crypto.randomUUID();
    this.placing.set(true);
    this.orders
      .place({ paymentMethod: this.payment, lines: this.cart.lines(), pointsToUse: this.points ?? 0, note: this.note.trim() || null, clientOrderId: this.clientOrderId })
      .subscribe({
        next: (o) => {
          this.placing.set(false);
          this.placed.set(o);
          this.cart.clear();
          this.plan.set(null);
          this.points = 0;
          this.note = '';
          this.clientOrderId = null;
          this.notice.set(null);
        },
        error: (e) => {
          this.placing.set(false);
          this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t('cart.err.failed') });
        },
      });
  }

  // ---------- saved carts ----------

  private loadCarts(): void {
    this.orders.listCarts().subscribe({ next: (c) => this.carts.set(c), error: () => undefined });
  }

  saveCart(): void {
    const bad = validateCartName(this.saveName);
    this.saveError.set(bad);
    if (bad) return;
    this.orders.createCart(this.saveName.trim(), this.cart.lines()).subscribe({
      next: () => { this.saveName = ''; this.notice.set({ severity: 'success', text: this.i18n.t('cart.savedOk') }); this.loadCarts(); },
      error: (e: unknown) => this.saveError.set(e instanceof HttpErrorResponse && e.status === 409 ? 'cart.err.duplicateName' : 'cart.err.failed'),
    });
  }

  loadSaved(c: SavedCart): void {
    this.orders.getCart(c.id).subscribe({
      next: (v) => {
        this.cart.replace(v.lines.map((l) => ({ productId: l.productId, code: l.code, nameEn: l.nameEn, nameAr: l.nameAr, qty: l.qty })));
        this.notice.set(v.unavailable.length > 0 ? { severity: 'warn', text: this.i18n.t('cart.unavailable') } : null);
        this.changed();
      },
      error: () => this.notice.set({ severity: 'error', text: this.i18n.t('cart.err.failed') }),
    });
  }

  deleteCart(c: SavedCart): void {
    this.orders.deleteCart(c.id).subscribe({ next: () => this.loadCarts(), error: () => this.notice.set({ severity: 'error', text: this.i18n.t('cart.err.failed') }) });
  }
}
