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
import { AdminApi, MasterItem } from '../../core/admin/admin.api';
import { CatalogApi, Product } from '../../core/catalog/catalog.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { CartService, MAX_QTY } from '../../core/orders/cart.service';
import { Order, OrderPlan, OrdersApi, PaymentMethod, SavedCart } from '../../core/orders/orders.api';
import { serverMessage } from '../admin/user-form';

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
  imports: [FormsModule, NgTemplateOutlet, Button, InputNumber, InputText, Message, Paginator, Select, Tag, Textarea, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'shop.title' | t }}</h1>
        <p class="muted">{{ 'shop.subtitle' | t }}</p>
      </div>
    </header>

    @if (placed(); as orders) {
      <section class="done" data-testid="placed">
        <h2>{{ 'cart.placed' | t }}</h2>
        @for (o of orders; track o.id) {
          <p data-testid="placed-order">
            <strong class="ltr">#{{ o.orderNo }}</strong>
            <p-tag [severity]="o.status === 'preorder' ? 'warn' : 'success'" [value]="(o.status === 'preorder' ? 'shop.preOrder' : 'cart.requested') | t" />
            <span class="ltr">{{ money(o.net) }}</span>
          </p>
        }
        <p-button [label]="'cart.another' | t" (onClick)="placed.set(null)" data-testid="another" />
      </section>
    }

    <div class="shop">
      <section aria-labelledby="catalog-h">
        <h2 id="catalog-h" class="sr-only">{{ 'shop.catalog' | t }}</h2>
        <div class="filters">
          <input pInputText type="search" [(ngModel)]="search" (keyup.enter)="reload()" [placeholder]="'shop.search' | t" data-testid="search" />
          <p-select
            [options]="lines()"
            [optionLabel]="lineLabelField()"
            optionValue="id"
            [(ngModel)]="lineId"
            (ngModelChange)="reload()"
            [showClear]="true"
            [placeholder]="'shop.allLines' | t"
            appendTo="body"
          />
          <p-button severity="secondary" [label]="'common.search' | t" (onClick)="reload()" />
        </div>

        @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'admin.err.failed' | t }}</p-message> }

        <div class="products">
          @for (p of products(); track p.id) {
            <article class="product" data-testid="product">
              <h3>{{ name(p) }}</h3>
              <p class="muted"><span class="ltr">{{ p.code }}</span>@if (p.dose || p.pack) { · {{ [p.dose, p.pack].filter(isText).join(' · ') }} }</p>
              <p class="price"><span class="ltr">{{ money(p.pharmacyPrice) }}</span>
                @if (p.productDiscountPct > 0) { <p-tag severity="info" [value]="p.productDiscountPct + '% ' + ('shop.discount' | t)" data-testid="discount" /> }
              </p>
              <p-tag [severity]="p.preOrder ? 'warn' : 'success'" [value]="(p.preOrder ? 'shop.preOrder' : 'shop.inStock') | t" />
              <p-button [label]="'shop.add' | t" (onClick)="add(p)" data-testid="add" />
            </article>
          } @empty {
            <p class="muted">{{ 'shop.empty' | t }}</p>
          }
        </div>
        <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="page($event)" />
      </section>

      <aside class="cart" aria-labelledby="cart-h">
        <h2 id="cart-h">{{ 'cart.title' | t }}</h2>

        @if (notice(); as n) {
          <p-message [severity]="n.severity" [closable]="true" (onClose)="notice.set(null)" data-testid="notice">{{ n.text }}</p-message>
        }

        @for (i of cart.items(); track i.productId) {
          <div class="cart-line" data-testid="cart-line">
            <div>
              <strong>{{ lang() === 'ar' ? i.nameAr : i.nameEn }}</strong>
              <small class="muted ltr">{{ i.code }}</small>
              @if (unitNet(i.productId); as u) { <small class="ltr" data-testid="unit-net">{{ money(u) }}</small> }
            </div>
            <p-inputnumber
              [ngModel]="i.qty" (ngModelChange)="setQty(i.productId, $event)"
              [min]="1" [max]="maxQty" [useGrouping]="false" [showButtons]="true" buttonLayout="horizontal" [ariaLabel]="'cart.qty' | t"
              [attr.data-testid]="'qty-' + i.code"
            />
            <p-button severity="danger" [text]="true" [label]="'cart.remove' | t" (onClick)="remove(i.productId)" data-testid="remove" />
          </div>
        } @empty {
          <p class="muted" data-testid="cart-empty">{{ 'cart.empty' | t }}</p>
        }

        @if (cart.count() > 0) {
          <div class="opts">
            <label for="pay">{{ 'cart.payment' | t }}</label>
            <p-select inputId="pay" [options]="payOptions()" optionLabel="label" optionValue="value" [(ngModel)]="payment" (ngModelChange)="changed()" [fluid]="true" appendTo="body" data-testid="payment" />
            <label for="points">{{ 'cart.points' | t }}</label>
            <p-inputnumber inputId="points" [(ngModel)]="points" (ngModelChange)="changed()" [min]="0" [useGrouping]="false" [fluid]="true" data-testid="points" />
            <label for="note">{{ 'cart.note' | t }}</label>
            <textarea pTextarea id="note" rows="2" [maxlength]="maxNote" [(ngModel)]="note" (ngModelChange)="resetId()" data-testid="note"></textarea>
          </div>

          @if (quoteError(); as e) { <p-message severity="error" data-testid="quote-error">{{ e }}</p-message> }

          @if (plan(); as p) {
            @if (p.main && p.preOrder) { <p-message severity="info" data-testid="split-note">{{ 'cart.splitNote' | t }}</p-message> }
            @if (p.main) { <ng-container *ngTemplateOutlet="summary; context: { o: p.main, title: 'cart.nowPart' }" /> }
            @if (p.preOrder) { <ng-container *ngTemplateOutlet="summary; context: { o: p.preOrder, title: 'shop.preOrder' }" /> }
            <small class="muted">{{ 'cart.pricesByServer' | t }}</small>
          }

          <p-button [label]="(placing() ? 'cart.placing' : 'cart.place') | t" [disabled]="placing() || !plan()" (onClick)="place()" data-testid="place" />

          <div class="saveas">
            <input pInputText [(ngModel)]="saveName" [maxlength]="maxName" [placeholder]="'cart.saveName' | t" [attr.aria-label]="'cart.saveAs' | t" data-testid="save-name" />
            <p-button severity="secondary" [label]="'cart.save' | t" (onClick)="saveCart()" data-testid="save-cart" />
          </div>
          @if (saveError(); as e) { <small class="err" data-testid="save-error">{{ e | t }}</small> }
        }

        <h3>{{ 'cart.saved' | t }}</h3>
        @for (c of carts(); track c.id) {
          <div class="saved" data-testid="saved-cart">
            <span>{{ c.name }}</span>
            <p-button severity="secondary" [text]="true" [label]="'cart.load' | t" (onClick)="loadSaved(c)" data-testid="load-cart" />
            <p-button severity="danger" [text]="true" [label]="'cart.delete' | t" (onClick)="deleteCart(c)" data-testid="delete-cart" />
          </div>
        } @empty {
          <p class="muted">{{ 'cart.noSaved' | t }}</p>
        }
      </aside>
    </div>

    <ng-template #summary let-o="o" let-title="title">
      <table class="sum" [attr.data-testid]="'sum-' + o.status">
        <caption>{{ title | t }}</caption>
        <tr><th>{{ 'cart.gross' | t }}</th><td class="ltr">{{ money(o.price.gross) }}</td></tr>
        @if (o.price.productDiscount > 0) { <tr><th>{{ 'cart.productDiscount' | t }}</th><td class="ltr">{{ money(o.price.productDiscount) }}</td></tr> }
        @if (o.price.cashDiscount > 0) { <tr><th>{{ 'cart.cashDiscount' | t }} ({{ o.price.cashDiscountPct }}%)</th><td class="ltr">{{ money(o.price.cashDiscount) }}</td></tr> }
        @if (o.price.pointsUsed > 0) { <tr><th>{{ 'cart.pointsValue' | t }}</th><td class="ltr">{{ money(o.price.pointsValue) }}</td></tr> }
        <tr class="net"><th>{{ 'cart.net' | t }}</th><td class="ltr" data-testid="net">{{ money(o.price.net) }}</td></tr>
      </table>
    </ng-template>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .filters input { flex: 1; min-width: 9rem; }
    .filters p-select { flex: 1; min-width: 9rem; }
    .shop { display: grid; grid-template-columns: minmax(0, 2fr) minmax(18rem, 1fr); gap: 1.5rem; align-items: start; }
    @media (max-width: 60rem) { .shop { grid-template-columns: minmax(0, 1fr); } }
    .shop > * { min-width: 0; }
    .products { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.75rem; margin: 0.75rem 0; }
    .product { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.4rem; }
    .product h3 { margin: 0; font-size: 1rem; }
    .price { font-weight: 600; margin: 0; display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
    .cart { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem; }
    .cart-line { display: grid; grid-template-columns: 1fr auto auto; gap: 0.5rem; align-items: center; }
    .cart-line > div { display: flex; flex-direction: column; min-width: 0; }
    .cart-line p-inputnumber { width: 8.5rem; }
    .cart-line ::ng-deep .p-inputnumber-input { width: 3rem; min-width: 0; text-align: center; }
    .opts { display: flex; flex-direction: column; gap: 0.35rem; }
    .sum { width: 100%; border-collapse: collapse; }
    .sum caption { text-align: start; font-weight: 600; padding: 0.25rem 0; }
    .sum th { text-align: start; font-weight: 400; }
    .sum td { text-align: end; }
    .sum .net th, .sum .net td { font-weight: 700; border-top: 1px solid var(--p-content-border-color, #ddd); }
    .saveas { display: flex; gap: 0.5rem; }
    .saveas input { flex: 1; min-width: 0; }
    .saved { display: flex; align-items: center; gap: 0.25rem; }
    .saved span { flex: 1; }
    .done { border: 1px solid var(--p-green-500, #22c55e); border-radius: 0.5rem; padding: 0.75rem; margin-bottom: 1rem; }
    .done p { display: flex; gap: 0.5rem; align-items: center; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  `,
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
