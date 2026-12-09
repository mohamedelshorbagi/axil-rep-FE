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
  templateUrl: './pharmacy-stock.html',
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
