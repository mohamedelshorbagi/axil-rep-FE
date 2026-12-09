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
import { EXPENSE_STATUSES, Expense, MAX_REASON, TargetsApi, validateDecision } from '../../core/targets/targets.api';

const PAGE_SIZE = 20;

/** Managers decide reps' expense claims in their areas: approve, or reject with a reason. The receipt file itself cannot be shown until file storage exists. */
@Component({
  selector: 'app-expenses-approval',
  imports: [FormsModule, Button, Dialog, Message, Paginator, Tag, Textarea, TPipe],
  templateUrl: './expenses-approval.html',
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.75rem; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; display: grid; gap: 0.4rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    textarea { width: 100%; }
  `,
})
export class ExpensesApproval implements OnInit {
  private readonly api = inject(TargetsApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly statuses = EXPENSE_STATUSES;
  protected readonly status = signal<string>('submitted');
  protected readonly items = signal<Expense[]>([]);
  protected readonly total = signal(0);
  protected readonly totalAmount = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly rejecting = signal<Expense | null>(null);
  protected readonly rejectError = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected reason = '';

  protected sev(s: string): 'info' | 'success' | 'danger' { return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : 'info'; }

  ngOnInit(): void { this.load(); }
  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  approve(x: Expense): void { this.decide(x, true, '', 'expenses.approved'); }
  askReject(x: Expense): void { this.reason = ''; this.rejectError.set(null); this.rejecting.set(x); }
  reject(): void {
    const x = this.rejecting();
    if (!x) return;
    const err = validateDecision(false, this.reason);
    if (err) return this.rejectError.set(err);
    this.decide(x, false, this.reason, 'expenses.rejected');
  }

  private decide(x: Expense, approve: boolean, reason: string, doneKey: string): void {
    this.busy.set(true); this.notice.set(null);
    this.api.decide(x.id, approve, reason).subscribe({
      next: () => { this.busy.set(false); this.rejecting.set(null); this.notice.set({ severity: 'success', text: this.i18n.t(doneKey) }); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false); this.rejecting.set(null);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.load();
      },
    });
  }

  private load(): void {
    this.api.expenses(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.totalAmount.set(p.totalAmount); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
