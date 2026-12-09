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
  templateUrl: './my-orders.html',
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
