import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { AuthService } from '../../core/auth/auth.service';
import { CatalogApi, Product } from '../../core/catalog/catalog.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { CountDraft, MAX_QUANTITY, PharmacyStockApi, StockHistoryRow, StockLine, addCount, validateCounts } from '../../core/pharmacy-stock/pharmacy-stock.api';
import { PharmacyAssignment, SalesAreasApi } from '../../core/sales-areas/sales-areas.api';

/** What is on a pharmacy's shelves. Reps (pharmacy_stock.record) add a new count (a count is never edited, each one is kept in the history); anyone with pharmacy_stock.view reads the latest per product and the history. */
@Component({
  selector: 'app-pharmacy-stock',
  imports: [FormsModule, Button, InputText, Message, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'pstock.title' | t }}</h1><p class="muted">{{ 'pstock.subtitle' | t }}</p></div></header>

    <label>{{ 'pstock.pharmacy' | t }} <input pInputText [(ngModel)]="pharmacySearch" (ngModelChange)="findPharmacies()" class="ltr" data-testid="pharmacy-search" /></label>
    @if (searchError(); as e) { <p-message severity="error" data-testid="search-error">{{ e | t }}</p-message> }
    <ul class="pick" data-testid="pharmacy-results">
      @for (p of pharmacies(); track p.id) {
        <li><button type="button" class="link" (click)="choose(p)" data-testid="pharmacy">{{ p.name }} <span class="muted ltr">{{ p.systemCode }}</span></button></li>
      }
    </ul>

    @if (chosen(); as c) {
      <h2 data-testid="chosen">{{ c.name }}</h2>
      @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
      @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
      @if (loaded() && lines().length === 0) { <p class="muted" data-testid="empty">{{ 'pstock.empty' | t }}</p> }
      @if (lines().length > 0) {
        <div class="scroll"><table class="tbl" data-testid="latest">
          <thead><tr><th>{{ 'pstock.product' | t }}</th><th class="r">{{ 'pstock.quantity' | t }}</th><th>{{ 'pstock.recordedAt' | t }}</th><th></th></tr></thead>
          <tbody>
            @for (l of lines(); track l.productId) {
              <tr data-testid="line"><td>{{ lang() === 'ar' ? l.nameAr : l.nameEn }} <span class="muted ltr">{{ l.code }}</span></td><td class="r ltr" data-testid="qty">{{ l.quantity }}</td><td class="ltr">{{ l.recordedAt.slice(0, 10) }}</td>
                <td><p-button size="small" [text]="true" [label]="'pstock.history' | t" (onClick)="showHistory(l)" data-testid="history" /></td></tr>
            }
          </tbody>
        </table></div>
      }
      @if (historyOf(); as h) {
        <section data-testid="history-box">
          <h3>{{ 'pstock.history' | t }}: {{ lang() === 'ar' ? h.nameAr : h.nameEn }}</h3>
          @for (r of history(); track r.id) { <p data-testid="history-row"><strong class="ltr">{{ r.quantity }}</strong> · <span class="ltr">{{ r.recordedAt.slice(0, 16).replace('T', ' ') }}</span></p> }
        </section>
      }

      @if (canRecord()) {
        <section class="rec" data-testid="record">
          <h3>{{ 'pstock.new' | t }}</h3>
          <label>{{ 'pstock.findProduct' | t }} <input pInputText [(ngModel)]="productSearch" (ngModelChange)="findProducts()" data-testid="product-search" /></label>
          <ul class="pick">
            @for (p of products(); track p.id) { <li><button type="button" class="link" (click)="add(p)" data-testid="product">{{ lang() === 'ar' ? p.nameAr : p.nameEn }} <span class="muted ltr">{{ p.code }}</span></button></li> }
          </ul>
          @for (r of draft(); track r.productId) {
            <div class="row" data-testid="draft-row">
              <span>{{ lang() === 'ar' ? r.nameAr : r.nameEn }}</span>
              <input type="number" min="0" [max]="maxQuantity" step="1" [(ngModel)]="r.quantity" class="ltr qty" data-testid="draft-qty" />
              <p-button size="small" [text]="true" severity="danger" [label]="'pstock.remove' | t" (onClick)="remove(r)" />
            </div>
          }
          @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e | t }}</p-message> }
          <p-button [label]="'common.save' | t" [disabled]="busy() || draft().length === 0" (onClick)="save()" data-testid="save" />
        </section>
      }
    }
  `,
  styles: `
    .pick { list-style: none; padding: 0; display: grid; gap: 0.2rem; }
    .link { background: none; border: 0; padding: 0.2rem 0; cursor: pointer; text-align: start; color: var(--p-primary-color, #2563eb); }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .rec { display: grid; gap: 0.5rem; max-width: 36rem; margin-top: 1.25rem; }
    .row { display: flex; gap: 0.6rem; align-items: center; }
    .qty { width: 7rem; }
  `,
})
export class PharmacyStock {
  private readonly api = inject(PharmacyStockApi);
  private readonly areas = inject(SalesAreasApi);
  private readonly catalog = inject(CatalogApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  protected readonly lang = this.i18n.lang;
  protected readonly maxQuantity = MAX_QUANTITY;
  protected readonly canRecord = () => this.auth.hasPermission('pharmacy_stock.record');
  protected readonly pharmacies = signal<PharmacyAssignment[]>([]);
  protected readonly searchError = signal<string | null>(null);
  protected readonly products = signal<Product[]>([]);
  protected readonly chosen = signal<PharmacyAssignment | null>(null);
  protected readonly lines = signal<StockLine[]>([]);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly historyOf = signal<StockLine | null>(null);
  protected readonly history = signal<StockHistoryRow[]>([]);
  protected readonly draft = signal<CountDraft[]>([]);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected pharmacySearch = '';
  protected productSearch = '';

  findPharmacies(): void {
    this.searchError.set(null);
    if (!this.pharmacySearch.trim()) return this.pharmacies.set([]);
    this.areas.pharmacies({ search: this.pharmacySearch, salesAreaId: '', unassigned: false }, 0, 10).subscribe({ next: (p) => this.pharmacies.set(p.items),
      error: (e: HttpErrorResponse) => { this.pharmacies.set([]); this.searchError.set(e.status === 403 ? 'pstock.err.search' : 'orders.err.failed'); },
    });
  }

  choose(p: PharmacyAssignment): void {
    this.chosen.set(p); this.pharmacies.set([]); this.draft.set([]); this.historyOf.set(null); this.notice.set(null); this.formError.set(null);
    this.load();
  }

  findProducts(): void {
    if (!this.productSearch.trim()) return this.products.set([]);
    this.catalog.list({ search: this.productSearch, skip: 0, take: 10 }).subscribe({ next: (p) => this.products.set(p.items), error: () => this.products.set([]) });
  }
  add(p: Product): void { this.draft.set(addCount(this.draft(), p)); this.products.set([]); this.productSearch = ''; }
  remove(r: CountDraft): void { this.draft.set(this.draft().filter((x) => x !== r)); }

  showHistory(l: StockLine): void {
    const c = this.chosen();
    if (!c) return;
    this.historyOf.set(l); this.history.set([]);
    this.api.history(c.id, l.productId).subscribe({ next: (h) => this.history.set(h), error: () => this.historyOf.set(null) });
  }

  save(): void {
    const c = this.chosen();
    if (!c) return;
    const err = validateCounts(this.draft());
    if (err) return this.formError.set(err);
    this.formError.set(null); this.busy.set(true);
    this.api.record(c.id, this.draft()).subscribe({
      next: () => { this.busy.set(false); this.draft.set([]); this.notice.set({ severity: 'success', text: this.i18n.t('pstock.saved') }); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') }); },
    });
  }

  private load(): void {
    const c = this.chosen();
    if (!c) return;
    this.api.latest(c.id).subscribe({ next: (l) => { this.lines.set(l); this.loaded.set(true); this.loadFailed.set(false); }, error: () => this.loadFailed.set(true) });
  }
}
