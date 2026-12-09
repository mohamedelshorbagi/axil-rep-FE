import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { DeskApi, DeskOrder, DeskOrderSummary, QuantityEdit, deskActions } from '../../core/orders/desk.api';
import { PharmacySmsCard } from './pharmacy-sms-card';
import { I18nService } from '../../core/i18n/i18n.service';
import { PrintPageService } from '../../core/print/print-page.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { ORDER_STATUSES, OrderLine } from '../../core/orders/orders.api';
import { serverMessage } from '../admin/user-form';
import { MAX_REASON, statusSeverity } from './my-orders';

const PAGE_SIZE = 15;

/** The lines whose accepted quantity differs from what is saved now. Only these are sent. */
export function changedLines(lines: readonly OrderLine[], qty: Readonly<Record<string, number>>): QuantityEdit[] {
  return lines
    .filter((l) => qty[l.productId] !== undefined && qty[l.productId] !== (l.qtyAccepted ?? l.qtyRequested))
    .map((l) => ({ productId: l.productId, qty: qty[l.productId] }));
}

/** Translation key of what is wrong with a quantity change, or null when it can be sent. Mirrors the server rules. */
export function validateEdit(lines: readonly OrderLine[], qty: Readonly<Record<string, number>>, reason: string): string | null {
  const changes = changedLines(lines, qty);
  if (changes.length === 0) return 'desk.err.noChange';
  if (!reason.trim()) return 'desk.err.reasonRequired';
  if (reason.trim().length > MAX_REASON) return 'orders.err.reasonLong';
  for (const l of lines) {
    const q = qty[l.productId] ?? l.qtyAccepted ?? l.qtyRequested;
    if (!Number.isInteger(q) || q < 0 || q > l.qtyRequested) return 'desk.err.qtyRange';
  }
  const kept = lines.some((l) => (qty[l.productId] ?? l.qtyAccepted ?? l.qtyRequested) > 0);
  return kept ? null : 'desk.err.keepOne';
}

type Mode = 'edit' | 'reject' | 'cancel' | null;

/** Tele sales: the queue of incoming orders, quantity changes, accept, reject and cancel. */
@Component({
  selector: 'app-order-desk',
  imports: [FormsModule, DatePipe, Button, PharmacySmsCard, InputNumber, InputText, Message, Paginator, Tag, Textarea, TPipe],
  templateUrl: './order-desk.html',
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; align-items: center; }
    .filters input { width: 10rem; }
    .orders { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .order { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .amount { margin-inline-start: auto; font-weight: 600; }
    .small { font-size: 0.85rem; margin: 0.25rem 0 0; }
    .desk.open { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(22rem, 1fr); gap: 1rem; align-items: start; }
    .order.sel { border-color: var(--p6) !important; background: var(--p0) !important; }
    .detail { background: var(--surf); border: 1px solid var(--line); border-radius: 14px; padding: 1rem 1.1rem; overflow-x: auto; }
    @media (max-width: 70rem) { .desk.open { grid-template-columns: minmax(0, 1fr); } }
    .detail h3 { font-size: 1rem; margin: 0.6rem 0 0.3rem; }
    .lines, .sum { width: 100%; border-collapse: collapse; }
    .lines th { text-align: start; font-weight: 600; padding: 0.2rem 0.4rem; }
    .lines td { padding: 0.2rem 0.4rem; }
    .lines ::ng-deep .p-inputnumber-input { width: 5rem; min-width: 0; }
    .end, .sum td { text-align: end; }
    .sum th { text-align: start; font-weight: 400; }
    .sum .net th, .sum .net td { font-weight: 700; border-top: 1px solid var(--p-content-border-color, #ddd); }
    .timeline { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
    .timeline li { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .reason { font-style: italic; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 0.75rem; }
    .reason-box { display: flex; flex-direction: column; gap: 0.35rem; margin-top: 0.6rem; max-width: 28rem; }
    .err { color: var(--p-red-500, #ef4444); }
  `,
})
export class OrderDesk implements OnInit {
  private readonly api = inject(DeskApi);
  private readonly i18n = inject(I18nService);
  private readonly printer = inject(PrintPageService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly lang = this.i18n.lang;

  protected readonly items = signal<DeskOrderSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<DeskOrder | null>(null);
  protected readonly detailFailed = signal(false);
  protected readonly mode = signal<Mode>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'warn' | 'error'; text: string } | null>(null);

  protected status: string | null = 'requested';
  protected orderNo: number | null = null;
  protected reason = '';
  protected qty: Record<string, number> = {};

  protected readonly statusOptions = computed(() => ORDER_STATUSES.map((s) => ({ value: s, label: this.i18n.t(`order.status.${s}`) })));
  protected readonly actions = computed(() => deskActions(this.detail()?.order.status ?? ''));

  /** Optional so the screen also works outside the router. */
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    if (this.route) {
      // Emits at once, and again when the top bar search opens a result while this screen is already shown.
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        const wanted = Number(params.get('orderNo'));
        this.orderNo = wanted > 0 ? wanted : null;
        // a searched order may be in any status
        this.status = this.orderNo ? null : 'requested';
        this.reload();
      });
    } else {
      this.load();
    }
  }

  protected severity = statusSeverity;
  protected money = (v: number) => v.toFixed(2);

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
    this.api.list({ status: this.status, orderNo: this.orderNo, skip: this.first(), take: PAGE_SIZE }).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  private closeDetail(): void {
    this.openId.set(null);
    this.detail.set(null);
    this.mode.set(null);
  }

  print(o: DeskOrderSummary): void { this.printer.open(this.printer.paths.deskOrder(o.id)).subscribe(); }

  toggle(o: DeskOrderSummary): void {
    if (this.openId() === o.id) return this.closeDetail();
    this.closeDetail();
    this.openId.set(o.id);
    this.detailFailed.set(false);
    this.api.get(o.id).subscribe({
      next: (d) => { if (this.openId() === o.id) this.show(d); },
      error: () => { if (this.openId() === o.id) this.detailFailed.set(true); },
    });
  }

  /** Shows an order exactly as the server has it, with every quantity box set to the saved accepted quantity. */
  private show(d: DeskOrder): void {
    this.detail.set(d);
    this.qty = Object.fromEntries(d.order.lines.map((l) => [l.productId, l.qtyAccepted ?? l.qtyRequested]));
    this.mode.set(null);
    this.reason = '';
    this.formError.set(null);
  }

  startMode(m: Exclude<Mode, null>): void {
    this.reason = '';
    this.formError.set(null);
    this.mode.set(m);
  }

  submit(d: DeskOrder): void {
    if (this.busy()) return;
    const id = d.order.id;
    const m = this.mode();
    if (m === 'edit') {
      const bad = validateEdit(d.order.lines, this.qty, this.reason);
      this.formError.set(bad);
      if (bad) return;
      this.run(this.api.editQuantities(id, this.reason.trim(), changedLines(d.order.lines, this.qty)), 'desk.savedOk');
    } else if (m === 'reject') {
      const bad = !this.reason.trim() ? 'desk.err.reasonRequired' : this.reason.trim().length > MAX_REASON ? 'orders.err.reasonLong' : null;
      this.formError.set(bad);
      if (bad) return;
      this.run(this.api.reject(id, this.reason.trim()), 'desk.rejectedOk');
    } else if (m === 'cancel') {
      if (this.reason.trim().length > MAX_REASON) return this.formError.set('orders.err.reasonLong');
      this.run(this.api.cancel(id, this.reason.trim() || null), 'orders.cancelledOk');
    }
  }

  accept(d: DeskOrder): void {
    if (this.busy()) return;
    this.run(this.api.accept(d.order.id), 'desk.acceptedOk');
  }

  private run(call: ReturnType<DeskApi['accept']>, okKey: string): void {
    const id = this.openId();
    this.busy.set(true);
    call.subscribe({
      next: (d) => {
        this.busy.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t(okKey) });
        if (this.openId() === id) this.show(d);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        const conflict = e instanceof HttpErrorResponse && e.status === 409;
        this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(conflict ? 'desk.err.conflict' : 'orders.err.failed') });
        if (conflict && id) {
          // someone else moved the order first: show it the way it is now
          this.api.get(id).subscribe({ next: (d) => { if (this.openId() === id) this.show(d); }, error: () => undefined });
          this.load();
        }
      },
    });
  }
}
