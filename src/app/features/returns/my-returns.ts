import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { CatalogApi, Product } from '../../core/catalog/catalog.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { DraftReturnLine, MAX_BATCH, MAX_NOTE, MAX_QTY, RETURN_STATUSES, ReturnSummary, ReturnView, ReturnsApi, toInputs, validateReturn } from '../../core/returns/returns.api';

const PAGE_SIZE = 10;
export const returnSeverity = (s: string): 'info' | 'success' | 'danger' | 'secondary' => (s === 'approved' || s === 'received' ? 'success' : s === 'rejected' ? 'danger' : 'info');

/** The pharmacy returns expired or near-expiry stock: pick products, say how many, which expiry and batch. Tele sales decides; an approval brings a replacement order. */
@Component({
  selector: 'app-my-returns',
  imports: [FormsModule, DatePipe, Button, InputText, Message, Paginator, Tag, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'returns.title' | t }}</h1><p class="muted">{{ 'returns.subtitle' | t }}</p></div>
      <p-button [label]="(creating() ? 'common.cancel' : 'returns.new') | t" [severity]="creating() ? 'secondary' : 'primary'" (onClick)="toggleNew()" data-testid="new" /></header>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

    @if (creating()) {
      <section class="form" data-testid="form">
        <label for="rs">{{ 'returns.findProduct' | t }}</label>
        <input pInputText id="rs" [(ngModel)]="search" (ngModelChange)="find()" class="ltr" data-testid="search" />
        @if (found().length > 0) {
          <ul class="found" data-testid="found">
            @for (p of found(); track p.id) { <li><button type="button" (click)="add(p)" [attr.data-testid]="'add-' + p.id">{{ p.code }} · {{ lang() === 'ar' ? p.nameAr : p.nameEn }}</button></li> }
          </ul>
        }
        @for (l of lines(); track $index) {
          <div class="line" data-testid="line">
            <strong>{{ l.code }} · {{ l.name }}</strong>
            <label>{{ 'returns.qty' | t }} <input type="number" min="1" [max]="maxQty" [(ngModel)]="l.quantity" class="ltr" [attr.data-testid]="'qty-' + $index" /></label>
            <label>{{ 'returns.expiry' | t }} <input type="date" [(ngModel)]="l.expiryDate" class="ltr" [attr.data-testid]="'expiry-' + $index" /></label>
            <label>{{ 'returns.batch' | t }} <input type="text" [(ngModel)]="l.batchNo" [maxlength]="maxBatch" class="ltr" /></label>
            <p-button severity="secondary" [text]="true" icon="pi pi-trash" (onClick)="remove($index)" [attr.data-testid]="'remove-' + $index" />
          </div>
        }
        <label for="rn">{{ 'returns.note' | t }}</label>
        <textarea pTextarea id="rn" rows="2" [(ngModel)]="note" [maxlength]="maxNote" data-testid="note"></textarea>
        @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e | t }}</p-message> }
        <p-button [label]="'returns.send' | t" [disabled]="busy()" (onClick)="send()" data-testid="send" />
      </section>
    }

    <div class="tabs">
      @for (s of statuses; track s) {
        <p-button size="small" [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" [label]="(s ? 'returns.status.' + s : 'plans.all') | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + (s || 'all')" />
      }
    </div>
    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'returns.empty' | t }}</p> }

    <ul class="list">
      @for (r of items(); track r.id) {
        <li class="card" data-testid="return">
          <div class="row">
            <strong class="ltr" data-testid="no">#{{ r.returnNo }}</strong>
            <p-tag [severity]="sev(r.status)" [value]="'returns.status.' + r.status | t" data-testid="status" />
            <span class="muted ltr">{{ r.createdAt | date: 'medium' }}</span>
            <span class="muted">{{ r.lineCount }} {{ 'returns.lines' | t }}</span>
            <p-button severity="secondary" [text]="true" [label]="(openId() === r.id ? 'orders.hide' : 'orders.details') | t" (onClick)="toggle(r)" data-testid="toggle" />
          </div>
          @if (openId() === r.id && detail(); as d) {
            <div data-testid="detail">
              <table class="tbl">
                <thead><tr><th>{{ 'stock.code' | t }}</th><th>{{ 'stock.product' | t }}</th><th class="r">{{ 'returns.qty' | t }}</th><th>{{ 'returns.expiry' | t }}</th><th>{{ 'returns.batch' | t }}</th><th class="r">{{ 'returns.replacement' | t }}</th></tr></thead>
                <tbody>
                  @for (l of d.lines; track l.id) {
                    <tr><td class="ltr">{{ l.productCode }}</td><td>{{ lang() === 'ar' ? l.productNameAr : l.productNameEn }}</td><td class="r ltr">{{ l.quantity }}</td><td class="ltr">{{ l.expiryDate }}</td><td class="ltr">{{ l.batchNo }}</td>
                      <td class="r ltr">{{ l.replacementQuantity ?? '' }}</td></tr>
                  }
                </tbody>
              </table>
              @if (d.note) { <p class="muted">{{ d.note }}</p> }
              @if (d.status === 'rejected' && d.rejectReason) { <p data-testid="reject-reason">{{ 'returns.rejectedFor' | t }}: {{ d.rejectReason }}</p> }
              @if (d.replacementOrderId) { <p class="muted" data-testid="replacement">{{ 'returns.replacementOrder' | t }}</p> }
            </div>
          }
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />
  `,
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.75rem 0; }
    .form { display: grid; gap: 0.5rem; max-width: 48rem; margin-bottom: 1rem; padding: 0.75rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; }
    .found { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.2rem; }
    .found button { width: 100%; text-align: start; padding: 0.35rem 0.5rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.35rem; background: transparent; color: inherit; cursor: pointer; }
    .line { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .tbl { width: 100%; border-collapse: collapse; margin-top: 0.5rem; }
    .tbl th, .tbl td { padding: 0.3rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    textarea { width: 100%; }
  `,
})
export class MyReturns implements OnInit {
  private readonly api = inject(ReturnsApi);
  private readonly catalog = inject(CatalogApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxQty = MAX_QTY;
  protected readonly maxNote = MAX_NOTE;
  protected readonly maxBatch = MAX_BATCH;
  protected readonly statuses = ['', ...RETURN_STATUSES];
  protected readonly sev = returnSeverity;
  protected readonly status = signal('');
  protected readonly items = signal<ReturnSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<ReturnView | null>(null);
  protected readonly creating = signal(false);
  protected readonly lines = signal<DraftReturnLine[]>([]);
  protected readonly found = signal<Product[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected search = '';
  protected note = '';

  ngOnInit(): void { this.load(); }

  toggleNew(): void { this.creating.set(!this.creating()); this.formError.set(null); }

  find(): void {
    const s = this.search.trim();
    if (s.length < 2) return this.found.set([]);
    this.catalog.list({ search: s, take: 8 }).subscribe({ next: (p) => this.found.set(p.items), error: () => this.found.set([]) });
  }

  add(p: Product): void {
    const name = this.lang() === 'ar' ? p.nameAr : p.nameEn;
    this.lines.set([...this.lines(), { productId: p.id, code: p.code, name, quantity: null, expiryDate: '', batchNo: '' }]);
    this.found.set([]); this.search = '';
  }

  remove(i: number): void { this.lines.set(this.lines().filter((_, n) => n !== i)); }

  send(): void {
    const err = validateReturn(this.lines(), this.note);
    if (err) return this.formError.set(err);
    this.formError.set(null);
    this.busy.set(true);
    this.api.submit(toInputs(this.lines()), this.note).subscribe({
      next: (r) => {
        this.busy.set(false); this.creating.set(false); this.lines.set([]); this.note = '';
        this.notice.set({ severity: 'success', text: this.i18n.t('returns.sent').replace('{n}', String(r.returnNo)) });
        this.first.set(0); this.load();
      },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(null); this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') }); },
    });
  }

  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.openId.set(null); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  toggle(r: ReturnSummary): void {
    if (this.openId() === r.id) { this.openId.set(null); this.detail.set(null); return; }
    this.openId.set(r.id); this.detail.set(null);
    this.api.get(r.id).subscribe({ next: (d) => this.detail.set(d), error: () => this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') }) });
  }

  private load(): void {
    this.api.mine(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
