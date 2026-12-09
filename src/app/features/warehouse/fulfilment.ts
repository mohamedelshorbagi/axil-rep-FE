import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Observable } from 'rxjs';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { PrintPageService } from '../../core/print/print-page.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { DeskOrderSummary } from '../../core/orders/desk.api';
import {
  DeliveryRep, FulfilmentApi, MAX_REASON, PickPlan, WAREHOUSE_STATUSES, isShort, shortLines, validateShortPick,
} from '../../core/fulfilment/fulfilment.api';

const PAGE_SIZE = 20;

/** The server's own words for a refused action (400 or 409), or null. */
function apiMessage(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse) || (e.status !== 400 && e.status !== 409)) return null;
  const m = (e.error as { error?: unknown } | null)?.error;
  return typeof m === 'string' ? m : null;
}

/** Warehouse: accepted orders waiting to be prepared, the batch pick plan, sending less, dispatch to a delivery rep, and the printed receipt. */
@Component({
  selector: 'app-fulfilment',
  imports: [FormsModule, DatePipe, Button, InputNumber, Message, Paginator, Tag, Textarea, TPipe],
  templateUrl: './fulfilment.html',
  styles: `
    .tabs { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
    .orders { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .order { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .end { margin-inline-start: auto; text-align: end; }
    .detail { margin-top: 0.6rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; display: flex; flex-direction: column; gap: 0.6rem; }
    .pick, .receipt table { width: 100%; border-collapse: collapse; }
    .pick th, .pick td, .receipt th, .receipt td { padding: 0.25rem 0.4rem; text-align: start; vertical-align: top; }
    .pick th.end, .pick td.end, .receipt th.end, .receipt td.end { text-align: end; }
    .part { display: block; }
    .box { border: 1px dashed var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.5rem; display: flex; flex-direction: column; gap: 0.4rem; }
    .box.row { flex-direction: row; }
    .err { color: var(--p-red-500, #ef4444); }
    .receipt { display: none; }
    @media print { .receipt { display: block; } }
  `,
})
export class Fulfilment implements OnInit {
  private readonly api = inject(FulfilmentApi);
  private readonly i18n = inject(I18nService);
  private readonly printer = inject(PrintPageService);

  protected readonly statuses = WAREHOUSE_STATUSES;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly lang = this.i18n.lang;
  protected readonly isShort = isShort;

  protected readonly status = signal<string>('accepted');
  protected readonly items = signal<DeskOrderSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly openId = signal<string | null>(null);
  protected readonly plan = signal<PickPlan | null>(null);
  protected readonly sendQty = signal<Record<string, number | null>>({});
  protected readonly reps = signal<DeliveryRep[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected reason = '';
  protected repId = '';

  ngOnInit(): void {
    this.load();
    this.api.deliveryReps().subscribe({ next: (r) => this.reps.set(r), error: () => undefined });
  }

  setStatus(s: string): void {
    this.status.set(s);
    this.first.set(0);
    this.close();
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.close();
    this.load();
  }

  private load(): void {
    this.api.queue(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  private close(): void {
    this.openId.set(null);
    this.plan.set(null);
    this.formError.set(null);
  }

  toggle(o: DeskOrderSummary): void {
    if (this.openId() === o.id) return this.close();
    this.close();
    this.openId.set(o.id);
    this.api.plan(o.id).subscribe({ next: (p) => { if (this.openId() === o.id) this.show(p); }, error: (e: unknown) => this.fail(e) });
  }

  private show(p: PickPlan): void {
    this.plan.set(p);
    this.sendQty.set(Object.fromEntries(p.lines.map((l) => [l.productId, l.qty])));
    this.reason = '';
    this.repId = p.deliveryRepId ?? '';
    this.formError.set(null);
  }

  setQty(productId: string, v: number | null): void {
    this.sendQty.update((m) => ({ ...m, [productId]: v }));
  }

  repName(id: string | null): string {
    return this.reps().find((r) => r.id === id)?.fullName ?? '';
  }

  prepare(p: PickPlan): void {
    this.run(this.api.prepare(p.order.id), 'fulfil.preparedOk');
  }

  sendLess(p: PickPlan): void {
    const bad = validateShortPick(p, this.sendQty(), this.reason);
    this.formError.set(bad);
    if (bad) return;
    this.run(this.api.shortPick(p.order.id, shortLines(p, this.sendQty()), this.reason), 'fulfil.shortOk');
  }

  dispatch(p: PickPlan): void {
    if (!this.repId) return;
    this.run(this.api.dispatch(p.order.id, this.repId), 'fulfil.dispatchedOk');
  }

  private run(call: Observable<unknown>, okKey: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t(okKey) });
        this.close();
        this.load();
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.notice.set({ severity: 'error', text: apiMessage(e) ?? this.i18n.t('orders.err.failed') });
    if (e instanceof HttpErrorResponse && e.status === 409) { this.close(); this.load(); }
  }

  /** The server's picking slip (A4, in the user's language); the on-screen receipt prints as a fallback when it cannot be fetched. */
  print(p: PickPlan): void {
    this.printer.open(this.printer.paths.pickingSlip(p.order.id)).subscribe({
      error: () => {
        document.body.classList.add('printing-receipt');
        try { window.print(); } finally { document.body.classList.remove('printing-receipt'); }
      },
    });
  }
}
