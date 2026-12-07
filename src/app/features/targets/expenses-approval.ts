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
  template: `
    <header class="page-head"><div><h1>{{ 'expenses.title' | t }}</h1><p class="muted">{{ 'expenses.subtitle' | t }}</p></div></header>
    <div class="tabs">
      @for (s of statuses; track s) {
        <p-button size="small" [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" [label]="'expenses.status.' + s | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + s" />
      }
    </div>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'expenses.empty' | t }}</p> }
    @if (items().length > 0) { <p class="muted" data-testid="total">{{ 'expenses.total' | t }}: <strong class="ltr">{{ totalAmount().toFixed(2) }}</strong></p> }

    <ul class="list">
      @for (x of items(); track x.id) {
        <li class="card" data-testid="expense">
          <div class="row">
            <strong data-testid="rep">{{ x.repName }}</strong>
            <span>{{ lang() === 'ar' ? x.typeNameAr : x.typeNameEn }}</span>
            <strong class="ltr" data-testid="amount">{{ x.amount.toFixed(2) }}</strong>
            <span class="muted ltr">{{ x.expenseDate }}</span>
            <p-tag [severity]="sev(x.status)" [value]="'expenses.status.' + x.status | t" />
          </div>
          @if (x.description) { <p class="muted">{{ x.description }}</p> }
          @if (x.status === 'rejected' && x.rejectReason) { <p data-testid="why">{{ 'returns.rejectedFor' | t }}: {{ x.rejectReason }}</p> }
          @if (x.status === 'submitted') {
            <div class="row">
              <p-button size="small" [label]="'returns.approve' | t" [disabled]="busy()" (onClick)="approve(x)" data-testid="approve" />
              <p-button size="small" severity="danger" [outlined]="true" [label]="'returns.reject' | t" (onClick)="askReject(x)" data-testid="reject" />
            </div>
          }
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />

    <p-dialog [visible]="rejecting() !== null" (visibleChange)="$event || rejecting.set(null)" [modal]="true" [header]="'returns.reject' | t" [style]="{ width: '28rem' }">
      <textarea pTextarea rows="4" [(ngModel)]="reason" [maxlength]="maxReason" data-testid="reject-text"></textarea>
      @if (rejectError(); as e) { <p-message severity="error" data-testid="reject-error">{{ e | t }}</p-message> }
      <ng-template #footer>
        <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="rejecting.set(null)" />
        <p-button severity="danger" [label]="'returns.reject' | t" [disabled]="busy()" (onClick)="reject()" data-testid="reject-confirm" />
      </ng-template>
    </p-dialog>
  `,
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
