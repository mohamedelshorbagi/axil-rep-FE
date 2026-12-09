import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  InventoryApi, MAX_NOTE, StockBatch, StockLevel, StockMovement, expiryState, stockCsv, validateNote, validateReceive, validateUnits,
} from '../../core/inventory/inventory.api';
import { serverMessage } from '../admin/user-form';

const PAGE_SIZE = 20;
const EXPORT_PAGE = 100;

type Mode = 'receive' | 'count' | 'writeoff';

/** Warehouse manager: stock per product, its batches with expiry flags, receiving, counting, write-off, minimum levels and the movement log. */
@Component({
  selector: 'app-stock',
  imports: [FormsModule, DatePipe, Button, Checkbox, Dialog, InputNumber, InputText, Message, Paginator, Tag, Textarea, TPipe],
  templateUrl: './stock.html',
  styles: `
    .head-actions { display: flex; gap: 0.5rem; }
    .cards { display: flex; gap: 0.75rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.5rem 0.9rem; display: flex; flex-direction: column; min-width: 9rem; }
    .card strong { font-size: 1.4rem; }
    .card.warn { border-color: var(--p-orange-500, #f97316); }
    .filters { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 0.75rem; }
    .check { display: inline-flex; gap: 0.4rem; align-items: center; }
    .products { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .product { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .nums { margin-inline-start: auto; }
    .detail { margin-top: 0.6rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; }
    .batches { width: 100%; border-collapse: collapse; margin: 0.5rem 0; }
    .batches th, .batches td { padding: 0.25rem 0.4rem; text-align: start; }
    .end { text-align: end !important; }
    .moves { list-style: none; margin: 0; padding: 0; font-size: 0.9rem; display: flex; flex-direction: column; gap: 0.2rem; }
    .form { display: flex; flex-direction: column; gap: 0.4rem; }
    .small { font-size: 0.9rem; margin: 0; }
    .err { color: var(--p-red-500, #ef4444); }
  `,
})
export class Stock implements OnInit {
  private readonly api = inject(InventoryApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxNote = MAX_NOTE;
  protected readonly lang = this.i18n.lang;
  protected readonly canManage = this.auth.hasPermission('inventory.manage');

  protected readonly items = signal<StockLevel[]>([]);
  protected readonly total = signal(0);
  protected readonly lowCount = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly exporting = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  protected readonly openId = signal<string | null>(null);
  protected readonly batches = signal<StockBatch[]>([]);
  protected readonly moves = signal<StockMovement[]>([]);
  protected readonly minValue = signal<number | null>(null);

  protected readonly mode = signal<Mode | null>(null);
  protected readonly target = signal<StockLevel | null>(null);
  protected readonly batch = signal<StockBatch | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly units = signal<number | null>(null);
  protected search = '';
  protected lowOnly = false;
  protected batchNo = '';
  protected expiry = '';
  protected note = '';

  protected readonly dialogTitle = computed(() => (this.mode() === 'receive' ? 'stock.receive' : this.mode() === 'count' ? 'stock.count' : 'stock.writeOff'));
  protected stateOf = (b: StockBatch) => (b.units > 0 ? (b.expired ? 'expired' : expiryState(b.expiryDate)) : 'ok');

  ngOnInit(): void {
    this.load();
    this.loadLowCount();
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
    this.api.stock(this.search, this.lowOnly, this.first(), PAGE_SIZE).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
        this.loaded.set(true);
        this.loadFailed.set(false);
      },
      error: () => this.loadFailed.set(true),
    });
  }

  private loadLowCount(): void {
    this.api.stock('', true, 0, 1).subscribe({ next: (r) => this.lowCount.set(r.total), error: () => undefined });
  }

  private closeDetail(): void {
    this.openId.set(null);
    this.batches.set([]);
    this.moves.set([]);
  }

  toggle(p: StockLevel): void {
    if (this.openId() === p.productId) return this.closeDetail();
    this.closeDetail();
    this.openId.set(p.productId);
    this.minValue.set(p.minUnits);
    this.loadDetail(p.productId);
  }

  private loadDetail(id: string): void {
    this.api.batches(id).subscribe({ next: (b) => { if (this.openId() === id) this.batches.set(b); }, error: () => undefined });
    this.api.movements(id, 0, 10).subscribe({ next: (m) => { if (this.openId() === id) this.moves.set(m.items); }, error: () => undefined });
  }

  saveMin(p: StockLevel): void {
    const v = this.minValue();
    if (v === null || this.busy() || validateUnits(v, true)) return;
    this.busy.set(true);
    this.api.setMinLevel(p.productId, v).subscribe({
      next: (lvl) => {
        this.busy.set(false);
        this.items.update((l) => l.map((x) => (x.productId === lvl.productId ? lvl : x)));
        this.notice.set({ severity: 'success', text: this.i18n.t('stock.minSaved') });
        this.loadLowCount();
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  openReceive(p: StockLevel | null): void {
    this.reset('receive');
    this.target.set(p ?? this.items().find((x) => x.productId === this.openId()) ?? null);
  }

  openBatch(m: 'count' | 'writeoff', b: StockBatch): void {
    this.reset(m);
    this.batch.set(b);
    if (m === 'count') this.units.set(b.units);
  }

  private reset(m: Mode): void {
    this.mode.set(m);
    this.target.set(null);
    this.batch.set(null);
    this.units.set(null);
    this.batchNo = '';
    this.expiry = '';
    this.note = '';
    this.formError.set(null);
  }

  closeDialog(): void {
    this.mode.set(null);
  }

  submit(): void {
    const m = this.mode();
    if (!m || this.busy()) return;
    const units = this.units();
    let bad: string | null;
    if (m === 'receive') bad = this.target() ? validateReceive({ batchNo: this.batchNo, expiryDate: this.expiry, units, note: this.note }) : 'stock.err.product';
    else bad = validateUnits(units, m === 'count') ?? validateNote(this.note, true) ?? this.overBatch(m, units);
    this.formError.set(bad);
    if (bad || units === null) return;
    const note = this.note.trim();
    const t = this.target();
    const b = this.batch();
    const call = m === 'receive'
      ? this.api.receive({ productId: t!.productId, batchNo: this.batchNo.trim(), expiryDate: this.expiry, units, note: note || null })
      : m === 'count' ? this.api.count(b!.id, units, note) : this.api.writeOff(b!.id, units, note);
    this.busy.set(true);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.closeDialog();
        this.notice.set({ severity: 'success', text: this.i18n.t(m === 'receive' ? 'stock.receivedOk' : m === 'count' ? 'stock.countedOk' : 'stock.writtenOffOk') });
        this.afterChange();
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  private overBatch(m: Mode, units: number | null): string | null {
    const b = this.batch();
    return m === 'writeoff' && b && units !== null && units > b.units ? 'stock.err.overBatch' : null;
  }

  private afterChange(): void {
    this.load();
    this.loadLowCount();
    const id = this.openId();
    if (id) this.loadDetail(id);
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    const conflict = e instanceof HttpErrorResponse && e.status === 409;
    const text = serverMessage(e) ?? (conflict && e instanceof HttpErrorResponse && typeof (e.error as { error?: unknown } | null)?.error === 'string'
      ? ((e.error as { error: string }).error) : this.i18n.t('orders.err.failed'));
    this.formError.set(null);
    this.notice.set({ severity: 'error', text });
    if (conflict) this.afterChange();
  }

  /** Every product that matches the current filters, as a CSV file. */
  exportCsv(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    const rows: StockLevel[] = [];
    const next = (skip: number): void => {
      this.api.stock(this.search, this.lowOnly, skip, EXPORT_PAGE).subscribe({
        next: (r) => {
          rows.push(...r.items);
          if (r.items.length === EXPORT_PAGE && rows.length < r.total) return next(skip + EXPORT_PAGE);
          this.download(rows);
          this.exporting.set(false);
        },
        error: () => { this.exporting.set(false); this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') }); },
      });
    };
    next(0);
  }

  private download(rows: StockLevel[]): void {
    const header = ['stock.code', 'stock.product', 'stock.onHand', 'stock.reserved', 'stock.available', 'stock.minLevel', 'stock.low'].map((k) => this.i18n.t(k));
    const blob = new Blob([stockCsv(rows, header, this.lang())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stock.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}
