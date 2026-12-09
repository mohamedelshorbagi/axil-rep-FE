import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { MAX_NOTE, MAX_QTY, RETURN_STATUSES, ReturnSummary, ReturnView, ReturnsApi, replacementChoices, validateRejection, validateReplacements } from '../../core/returns/returns.api';
import { returnSeverity } from './my-returns';

const PAGE_SIZE = 20;

/** Tele sales: pharmacies' return requests in their areas. Approving makes a replacement order (same product and quantity unless changed here; 0 = none). Rejecting needs a reason. */
@Component({
  selector: 'app-returns-desk',
  imports: [FormsModule, DatePipe, Button, Dialog, Message, Paginator, Tag, Textarea, TPipe],
  templateUrl: './returns-desk.html',
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.75rem; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .tbl { width: 100%; border-collapse: collapse; margin: 0.5rem 0; }
    .tbl th, .tbl td { padding: 0.3rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .small { width: 6rem; }
    textarea { width: 100%; }
  `,
})
export class ReturnsDesk implements OnInit {
  private readonly api = inject(ReturnsApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxQty = MAX_QTY;
  protected readonly maxNote = MAX_NOTE;
  protected readonly statuses = RETURN_STATUSES;
  protected readonly sev = returnSeverity;
  protected readonly status = signal<string>('submitted');
  protected readonly items = signal<ReturnSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<ReturnView | null>(null);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly rejectError = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected repl: Record<string, number | null> = {};
  protected reason = '';

  ngOnInit(): void { this.load(); }

  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.close(); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  toggle(r: ReturnSummary): void {
    if (this.openId() === r.id) return this.close();
    this.close(); this.openId.set(r.id);
    this.api.deskGet(r.id).subscribe({
      next: (d) => { this.detail.set(d); this.repl = Object.fromEntries(d.lines.map((l) => [l.id, l.quantity])); },
      error: () => this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') }),
    });
  }

  approve(d: ReturnView): void {
    const err = validateReplacements(d, this.repl);
    if (err) return this.formError.set(err);
    this.formError.set(null);
    this.decide(this.api.approve(d.id, replacementChoices(d, this.repl)), 'returns.approved');
  }

  askReject(): void { this.reason = ''; this.rejectError.set(null); this.rejecting.set(true); }

  reject(): void {
    const err = validateRejection(this.reason);
    if (err) return this.rejectError.set(err);
    const d = this.detail();
    if (d) this.decide(this.api.reject(d.id, this.reason), 'returns.rejected');
  }

  private decide(call: ReturnType<ReturnsApi['approve']>, doneKey: string): void {
    this.busy.set(true); this.notice.set(null);
    call.subscribe({
      next: () => { this.busy.set(false); this.rejecting.set(false); this.notice.set({ severity: 'success', text: this.i18n.t(doneKey) }); this.close(); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false); this.rejecting.set(false);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.close(); this.load();
      },
    });
  }

  private close(): void { this.openId.set(null); this.detail.set(null); this.formError.set(null); }

  private load(): void {
    this.api.desk(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
