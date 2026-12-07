import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { PrintPageService } from '../../core/print/print-page.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { CartService } from '../../core/orders/cart.service';
import { SpecialDiscountCard } from './special-discount-card';
import { ORDER_STATUSES, Order, OrderSummary, OrdersApi, TimelineEntry, canCancel } from '../../core/orders/orders.api';

const PAGE_SIZE = 10;
export const MAX_REASON = 500;

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

/** The colour of a status tag. Finished orders are green, problems red, waiting ones amber. */
export function statusSeverity(status: string): Severity {
  switch (status) {
    case 'delivered':
      return 'success';
    case 'cancelled':
    case 'rejected':
      return 'danger';
    case 'preorder':
    case 'awaiting':
      return 'warn';
    case 'requested':
      return 'secondary';
    default:
      return 'info';
  }
}

/** Translation key of what is wrong with the cancel reason, or null when it can be sent. Mirrors the server rule. */
export function validateReason(reason: string): string | null {
  return reason.trim().length > MAX_REASON ? 'orders.err.reasonLong' : null;
}

/** A pharmacy's orders: follow the status, read the history, cancel before acceptance, order the same again. */
@Component({
  selector: 'app-my-orders',
  imports: [FormsModule, DatePipe, Button, Message, Paginator, Tag, Textarea, TPipe, SpecialDiscountCard],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'orders.title' | t }}</h1>
        <p class="muted">{{ 'orders.subtitle' | t }}</p>
      </div>
    </header>

    @if (notice(); as n) {
      <p-message [severity]="n.severity" data-testid="notice">
        {{ n.text }}
        @if (n.goShop) { <p-button [text]="true" [label]="'orders.goShop' | t" (onClick)="goShop()" data-testid="go-shop" /> }
      </p-message>
    }

    @if (printFailed()) { <p-message severity="error" data-testid="print-error">{{ 'orders.err.print' | t }}</p-message> }

    <div class="filters">
      <div class="fchips" role="group" [attr.aria-label]="'orders.all' | t" data-testid="status-filter">
        <button type="button" [attr.aria-pressed]="!status" (click)="status = null; reload()">{{ 'orders.all' | t }}</button>
        @for (s of statusOptions(); track s.value) {
          <button type="button" [attr.aria-pressed]="status === s.value" (click)="status = s.value; reload()">{{ s.label }}</button>
        }
      </div>
    </div>

    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (loaded() && items().length === 0 && !loadFailed()) {
      <p class="muted" data-testid="empty">{{ (status ? 'orders.none' : 'orders.empty') | t }}</p>
    }

    <ul class="orders">
      @for (o of items(); track o.id) {
        <li class="order" data-testid="order">
          <div class="row">
            <strong class="ltr" data-testid="order-no">#{{ o.orderNo }}</strong>
            <p-tag [severity]="severity(o.status)" [value]="('order.status.' + o.status) | t" data-testid="status" />
            <span class="muted">{{ o.createdAt | date: 'medium' }}</span>
            <span class="muted">{{ o.lineCount }} {{ 'orders.items' | t }}</span>
            <span class="ltr amount">{{ money(o.net) }}</span>
            <p-button
              severity="secondary"
              [text]="true"
              [label]="(openId() === o.id ? 'orders.hide' : 'orders.details') | t"
              (onClick)="toggle(o)"
              data-testid="toggle"
            />
            <p-button severity="secondary" [text]="true" icon="pi pi-print" [label]="'orders.print' | t" (onClick)="print(o)" data-testid="print" />
          </div>
          @if (o.parentOrderId) { <p class="muted small">{{ preorderOf(o) }}</p> }
          @if (o.placedByRep) { <p class="muted small">{{ 'orders.byRep' | t }}</p> }

          @if (openId() === o.id) {
            <section class="detail" data-testid="detail">
              @if (detailFailed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }
              @if (detail(); as d) {
                <h3>{{ 'orders.lines' | t }}</h3>
                <table class="lines">
                  <tbody>
                    @for (l of d.lines; track l.productId) {
                      <tr data-testid="detail-line">
                        <td>{{ lang() === 'ar' ? l.nameAr : l.nameEn }}</td>
                        <td class="ltr">{{ 'orders.qty' | t }} {{ l.qtyRequested }}@if (l.qtyAccepted !== null && l.qtyAccepted !== l.qtyRequested) { · {{ 'orders.accepted' | t }} {{ l.qtyAccepted }} }</td>
                        <td class="ltr end">{{ money(l.unitNetPrice) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
                <table class="sum">
                  <tr><th>{{ 'cart.gross' | t }}</th><td class="ltr">{{ money(d.gross) }}</td></tr>
                  @if (d.productDiscount > 0) { <tr><th>{{ 'cart.productDiscount' | t }}</th><td class="ltr">{{ money(d.productDiscount) }}</td></tr> }
                  @if (d.cashDiscount > 0) { <tr><th>{{ 'cart.cashDiscount' | t }}</th><td class="ltr">{{ money(d.cashDiscount) }}</td></tr> }
                  @if (d.pointsValue > 0) { <tr><th>{{ 'cart.pointsValue' | t }}</th><td class="ltr">{{ money(d.pointsValue) }}</td></tr> }
                  <tr class="net"><th>{{ 'cart.net' | t }}</th><td class="ltr">{{ money(d.net) }}</td></tr>
                </table>
                @if (d.note) { <p class="muted">{{ d.note }}</p> }
              }

              <h3>{{ 'orders.timeline' | t }}</h3>
              <ol class="timeline" data-testid="timeline">
                @for (t of timeline(); track $index) {
                  <li data-testid="step">
                    <p-tag [severity]="severity(t.toStatus)" [value]="('order.status.' + t.toStatus) | t" />
                    <span class="muted">{{ t.at | date: 'medium' }}</span>
                    <span class="muted">{{ (t.byPharmacy ? 'orders.byYou' : 'orders.byTeam') | t }}</span>
                    @if (t.reason) { <span class="reason">{{ t.reason }}</span> }
                  </li>
                }
              </ol>

              <app-special-discount-card [orderId]="o.id" [orderStatus]="o.status" />

              <div class="actions">
                @if (cancellable(o)) {
                  @if (!cancelling()) {
                    <p-button severity="danger" [outlined]="true" [label]="'orders.cancel' | t" (onClick)="startCancel()" data-testid="cancel" />
                    <span class="muted small">{{ 'orders.cancelHelp' | t }}</span>
                  } @else {
                    <div class="cancel-box" data-testid="cancel-box">
                      <label for="reason">{{ 'orders.cancelReason' | t }}</label>
                      <textarea pTextarea id="reason" rows="2" [(ngModel)]="reason" [maxlength]="maxReason" data-testid="reason"></textarea>
                      @if (reasonError(); as e) { <small class="err" data-testid="reason-error">{{ e | t }}</small> }
                      <div class="row">
                        <p-button severity="danger" [label]="'orders.cancelConfirm' | t" [disabled]="busy()" (onClick)="confirmCancel(o)" data-testid="confirm-cancel" />
                        <p-button severity="secondary" [text]="true" [label]="'orders.keep' | t" (onClick)="cancelling.set(false)" data-testid="keep" />
                      </div>
                    </div>
                  }
                }
                <p-button [label]="'orders.again' | t" [disabled]="busy()" (onClick)="again(o)" data-testid="again" />
              </div>
            </section>
          }
        </li>
      }
    </ul>

    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />
  `,
  styles: `
    .filters { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
    .orders { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .order { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .amount { margin-inline-start: auto; font-weight: 600; }
    .small { font-size: 0.85rem; margin: 0.25rem 0 0; }
    .detail { margin-top: 0.6rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; }
    .detail h3 { font-size: 1rem; margin: 0.6rem 0 0.3rem; }
    .lines, .sum { width: 100%; border-collapse: collapse; }
    .lines td { padding: 0.2rem 0.4rem; }
    .end, .sum td { text-align: end; }
    .sum th { text-align: start; font-weight: 400; }
    .sum .net th, .sum .net td { font-weight: 700; border-top: 1px solid var(--p-content-border-color, #ddd); }
    .timeline { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
    .timeline li { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .reason { font-style: italic; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-top: 0.75rem; }
    .cancel-box { display: flex; flex-direction: column; gap: 0.35rem; width: 100%; max-width: 28rem; }
    .err { color: var(--p-red-500, #ef4444); }
  `,
})
export class MyOrders implements OnInit {
  private readonly api = inject(OrdersApi);
  private readonly i18n = inject(I18nService);
  private readonly printer = inject(PrintPageService);
  private readonly cart = inject(CartService);
  private readonly router = inject(Router);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly lang = this.i18n.lang;

  protected readonly items = signal<OrderSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<Order | null>(null);
  protected readonly detailFailed = signal(false);
  protected readonly timeline = signal<TimelineEntry[]>([]);

  protected readonly cancelling = signal(false);
  protected readonly reasonError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'warn' | 'error'; text: string; goShop?: boolean } | null>(null);

  protected status: string | null = null;
  protected reason = '';

  protected readonly statusOptions = computed(() => ORDER_STATUSES.map((s) => ({ value: s, label: this.i18n.t(`order.status.${s}`) })));

  ngOnInit(): void {
    this.load();
  }

  protected severity = statusSeverity;
  protected money = (v: number) => v.toFixed(2);
  protected cancellable = (o: OrderSummary): boolean => canCancel(o.status);

  protected readonly printFailed = signal(false);
  protected print(o: OrderSummary): void { this.printFailed.set(false); this.printer.open(this.printer.paths.order(o.id)).subscribe({ error: () => this.printFailed.set(true) }); }

  protected preorderOf(o: OrderSummary): string {
    const parent = this.items().find((i) => i.id === o.parentOrderId);
    return this.i18n.t('orders.preorderOf').replace('{n}', parent ? String(parent.orderNo) : '');
  }

  reload(): void {
    this.first.set(0);
    this.closeDetail();
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.closeDetail();
    this.load();
  }

  private load(): void {
    this.api.list({ status: this.status, skip: this.first(), take: PAGE_SIZE }).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
        this.loaded.set(true);
        this.loadFailed.set(false);
      },
      error: () => this.loadFailed.set(true),
    });
  }

  private closeDetail(): void {
    this.openId.set(null);
    this.detail.set(null);
    this.timeline.set([]);
    this.cancelling.set(false);
  }

  toggle(o: OrderSummary): void {
    if (this.openId() === o.id) return this.closeDetail();
    this.closeDetail();
    this.openId.set(o.id);
    this.detailFailed.set(false);
    this.reason = '';
    this.reasonError.set(null);
    this.fetchDetail(o.id);
  }

  /** Both reads belong to the order that is open. An answer for an order the pharmacy has since closed is ignored. */
  private fetchDetail(id: string): void {
    this.api.get(id).subscribe({
      next: (d) => { if (this.openId() === id) this.detail.set(d); },
      error: () => { if (this.openId() === id) this.detailFailed.set(true); },
    });
    this.api.timeline(id).subscribe({
      next: (t) => { if (this.openId() === id) this.timeline.set(t); },
      error: () => { if (this.openId() === id) this.detailFailed.set(true); },
    });
  }

  startCancel(): void {
    this.reason = '';
    this.reasonError.set(null);
    this.cancelling.set(true);
  }

  confirmCancel(o: OrderSummary): void {
    if (this.busy() || !canCancel(o.status)) return;
    const bad = validateReason(this.reason);
    this.reasonError.set(bad);
    if (bad) return;
    this.busy.set(true);
    this.api.cancel(o.id, this.reason.trim() || null).subscribe({
      next: () => {
        this.busy.set(false);
        this.cancelling.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t('orders.cancelledOk') });
        this.load();
        this.fetchDetail(o.id);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        const conflict = e instanceof HttpErrorResponse && e.status === 409;
        this.notice.set({ severity: 'error', text: this.i18n.t(conflict ? 'orders.err.conflict' : 'orders.err.failed') });
        if (conflict) {
          this.cancelling.set(false);
          this.load();   // the list now shows the status the order really has
          this.fetchDetail(o.id);
        }
      },
    });
  }

  again(o: OrderSummary): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.reorder(o.id).subscribe({
      next: (v) => {
        this.busy.set(false);
        if (v.lines.length === 0) {
          this.notice.set({ severity: 'warn', text: this.i18n.t('orders.againEmpty') });
          return;
        }
        this.cart.replace(v.lines.map((l) => ({ productId: l.productId, code: l.code, nameEn: l.nameEn, nameAr: l.nameAr, qty: l.qty })));
        if (v.unavailable.length > 0) {
          this.notice.set({ severity: 'warn', text: this.i18n.t('orders.againUnavailable'), goShop: true });
          return;
        }
        this.goShop();
      },
      error: () => {
        this.busy.set(false);
        this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') });
      },
    });
  }

  goShop(): void {
    void this.router.navigateByUrl('/shop');
  }
}
