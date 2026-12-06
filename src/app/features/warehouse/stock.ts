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
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'stock.title' | t }}</h1>
        <p class="muted">{{ 'stock.subtitle' | t }}</p>
      </div>
      <div class="head-actions">
        <p-button severity="secondary" [outlined]="true" icon="pi pi-download" [label]="'stock.export' | t" [disabled]="exporting()" (onClick)="exportCsv()" data-testid="export" />
        @if (canManage) { <p-button icon="pi pi-plus" [label]="'stock.receive' | t" (onClick)="openReceive(null)" data-testid="receive" /> }
      </div>
    </header>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

    <div class="cards">
      <div class="card" data-testid="card-products"><span class="muted">{{ 'stock.cardProducts' | t }}</span><strong>{{ total() }}</strong></div>
      <div class="card" [class.warn]="lowCount() > 0" data-testid="card-low"><span class="muted">{{ 'stock.cardLow' | t }}</span><strong>{{ lowCount() }}</strong></div>
    </div>

    <div class="filters">
      <input pInputText [(ngModel)]="search" (keydown.enter)="reload()" [placeholder]="'stock.search' | t" data-testid="search" />
      <label class="check"><p-checkbox inputId="low" [binary]="true" [(ngModel)]="lowOnly" (ngModelChange)="reload()" data-testid="low-only" /> {{ 'stock.lowOnly' | t }}</label>
      <p-button severity="secondary" [text]="true" [label]="'stock.searchBtn' | t" (onClick)="reload()" />
    </div>

    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'stock.empty' | t }}</p> }

    <ul class="products">
      @for (p of items(); track p.productId) {
        <li class="product" data-testid="product">
          <div class="row">
            <strong class="ltr" data-testid="code">{{ p.code }}</strong>
            <span data-testid="name">{{ lang() === 'ar' ? p.nameAr : p.nameEn }}</span>
            @if (p.low) { <p-tag severity="warn" [value]="'stock.low' | t" data-testid="low-flag" /> }
            @if (p.available <= 0) { <p-tag severity="danger" [value]="'stock.preorder' | t" data-testid="preorder-flag" /> }
            <span class="nums ltr">
              <span data-testid="on-hand" [title]="'stock.onHand' | t">{{ p.onHand }}</span> /
              <span data-testid="reserved" [title]="'stock.reserved' | t">{{ p.reserved }}</span> /
              <strong data-testid="available" [title]="'stock.available' | t">{{ p.available }}</strong>
            </span>
            <p-button severity="secondary" [text]="true" [label]="(openId() === p.productId ? 'orders.hide' : 'orders.details') | t" (onClick)="toggle(p)" data-testid="toggle" />
          </div>

          @if (openId() === p.productId) {
            <section class="detail" data-testid="detail">
              <div class="row">
                <span>{{ 'stock.minLevel' | t }}:</span>
                @if (canManage) {
                  <p-inputnumber [(ngModel)]="minValue" [min]="0" [useGrouping]="false" [showButtons]="false" data-testid="min-input" />
                  <p-button size="small" [label]="'common.save' | t" [disabled]="busy() || minValue() === null" (onClick)="saveMin(p)" data-testid="min-save" />
                } @else {
                  <strong class="ltr" data-testid="min-view">{{ p.minUnits ?? '-' }}</strong>
                }
                @if (canManage) { <p-button severity="secondary" [text]="true" icon="pi pi-plus" [label]="'stock.receive' | t" (onClick)="openReceive(p)" data-testid="receive-product" /> }
              </div>

              @if (batches().length === 0) { <p class="muted" data-testid="no-batches">{{ 'stock.noBatches' | t }}</p> }
              @if (batches().length > 0) {
                <table class="batches">
                  <thead><tr><th>{{ 'stock.batch' | t }}</th><th>{{ 'stock.expiry' | t }}</th><th class="end">{{ 'stock.units' | t }}</th><th></th></tr></thead>
                  <tbody>
                    @for (b of batches(); track b.id) {
                      <tr data-testid="batch">
                        <td class="ltr">{{ b.batchNo }}</td>
                        <td class="ltr">
                          {{ b.expiryDate }}
                          @switch (stateOf(b)) {
                            @case ('expired') { <p-tag severity="danger" [value]="'stock.expired' | t" data-testid="expiry-flag" /> }
                            @case ('soon') { <p-tag severity="warn" [value]="'stock.soon' | t" data-testid="expiry-flag" /> }
                          }
                        </td>
                        <td class="ltr end" data-testid="batch-units">{{ b.units }}</td>
                        <td class="end">
                          @if (canManage) {
                            <p-button size="small" severity="secondary" [text]="true" [label]="'stock.count' | t" (onClick)="openBatch('count', b)" data-testid="count" />
                            <p-button size="small" severity="danger" [text]="true" [label]="'stock.writeOff' | t" [disabled]="b.units === 0" (onClick)="openBatch('writeoff', b)" data-testid="writeoff" />
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              }

              <h3>{{ 'stock.recent' | t }}</h3>
              <ul class="moves" data-testid="movements">
                @for (m of moves(); track m.id) {
                  <li data-testid="move"><span class="ltr">{{ m.at | date: 'short' }}</span> · {{ ('stock.type.' + m.type) | t }} · <strong class="ltr">{{ m.units > 0 ? '+' : '' }}{{ m.units }}</strong> · <span class="ltr">{{ m.batchNo }}</span>@if (m.note) { · <span class="muted">{{ m.note }}</span> }</li>
                }
              </ul>
            </section>
          }
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />

    <p-dialog [visible]="mode() !== null" (visibleChange)="$event ? null : closeDialog()" [modal]="true" [style]="{ width: '30rem', maxWidth: '95vw' }" [header]="dialogTitle() | t">
      @if (mode(); as m) {
        <form class="form" (ngSubmit)="submit()" novalidate data-testid="stock-form">
          @if (m === 'receive') {
            @if (!target()) { <p class="muted small">{{ 'stock.pickProduct' | t }}</p> }
            @if (target(); as t) { <p class="small" data-testid="form-product"><strong class="ltr">{{ t.code }}</strong> {{ lang() === 'ar' ? t.nameAr : t.nameEn }}</p> }
            <label for="bn">{{ 'stock.batch' | t }}</label>
            <input pInputText id="bn" name="bn" class="ltr" [(ngModel)]="batchNo" [fluid]="true" data-testid="f-batch" />
            <label for="ex">{{ 'stock.expiry' | t }}</label>
            <input pInputText id="ex" name="ex" type="date" class="ltr" [(ngModel)]="expiry" [fluid]="true" data-testid="f-expiry" />
          } @else {
            <p class="small" data-testid="form-batch"><strong class="ltr">{{ batch()?.batchNo }}</strong> · <span class="ltr">{{ batch()?.units }}</span> {{ 'stock.units' | t }}</p>
          }
          <label for="un">{{ (m === 'count' ? 'stock.newUnits' : 'stock.units') | t }}</label>
          <p-inputnumber inputId="un" name="un" [(ngModel)]="units" [min]="0" [useGrouping]="false" [showButtons]="false" [fluid]="true" data-testid="f-units" />
          <label for="nt">{{ (m === 'receive' ? 'stock.noteOptional' : 'stock.noteRequired') | t }}</label>
          <textarea pTextarea id="nt" name="nt" rows="2" [(ngModel)]="note" [maxlength]="maxNote" [fluid]="true" data-testid="f-note"></textarea>
          @if (formError(); as e) { <small class="err" data-testid="form-error">{{ e | t }}</small> }
          <div class="row">
            <p-button type="submit" [label]="'common.save' | t" [disabled]="busy()" data-testid="f-save" />
            <p-button type="button" severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="closeDialog()" data-testid="f-cancel" />
          </div>
        </form>
      }
    </p-dialog>
  `,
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
