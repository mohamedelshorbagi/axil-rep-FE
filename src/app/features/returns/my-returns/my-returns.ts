import { Icon } from '../../../shared/icon/icon';
import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Textarea } from 'primeng/textarea';
import { CatalogApi, Product } from '../../../core/catalog/catalog.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { DraftReturnLine, MAX_BATCH, MAX_NOTE, MAX_QTY, RETURN_STATUSES, ReturnSummary, ReturnView, ReturnsApi, toInputs, validateReturn } from '../../../core/returns/returns.api';

const PAGE_SIZE = 10;
export const returnSeverity = (s: string): 'info' | 'success' | 'danger' | 'secondary' => (s === 'approved' || s === 'received' ? 'success' : s === 'rejected' ? 'danger' : 'info');

/** The pharmacy returns expired or near-expiry stock: pick products, say how many, which expiry and batch. Tele sales decides; an approval brings a replacement order. */
@Component({
  selector: 'app-my-returns',
  imports: [FormsModule, DatePipe, Button, InputText, Message, Paginator, Textarea, TPipe, EmptyState, ErrorState, Skeleton, StatusChip, Icon],
  templateUrl: './my-returns.html',
  styleUrl: './my-returns.scss',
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

  protected load(): void {
    this.api.mine(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
