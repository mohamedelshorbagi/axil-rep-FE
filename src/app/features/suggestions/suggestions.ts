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
import { MAX_REASON, SUGGESTION_STATUSES, SUGGESTION_TYPES, Suggestion, SuggestionsApi, changeRows, validateReview } from '../../core/suggestions/suggestions.api';

const PAGE_SIZE = 20;

/** Reps' suggested changes to doctors and pharmacies. A reviewer sees what would change (before and after) and approves or rejects with a reason. */
@Component({
  selector: 'app-suggestions',
  imports: [FormsModule, DatePipe, Button, Dialog, Message, Paginator, Tag, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'suggest.title' | t }}</h1><p class="muted">{{ 'suggest.subtitle' | t }}</p></div></header>

    <div class="tabs" role="tablist">
      @for (s of statuses; track s) {
        <p-button [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" size="small" [label]="'suggest.status.' + s | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + s" />
      }
      <span class="sep"></span>
      @for (t of types; track t) {
        <p-button [severity]="type() === t ? 'primary' : 'secondary'" [outlined]="type() !== t" size="small" [label]="'suggest.type.' + t | t" (onClick)="setType(t)" [attr.data-testid]="'type-' + t" />
      }
    </div>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'suggest.empty' | t }}</p> }

    <ul class="list">
      @for (s of items(); track s.id) {
        <li class="card" data-testid="suggestion">
          <div class="row">
            <strong data-testid="entity">{{ s.entityName }}</strong>
            <p-tag severity="secondary" [value]="'suggest.type.' + s.entityType | t" />
            <p-tag [severity]="sev(s.status)" [value]="'suggest.status.' + s.status | t" data-testid="status" />
            <span class="muted">{{ 'suggest.by' | t }} {{ s.proposedByName }} · <span class="ltr">{{ s.createdAt | date: 'short' }}</span></span>
          </div>
          <table class="chg" data-testid="changes">
            <thead><tr><th>{{ 'suggest.field' | t }}</th><th>{{ 'suggest.from' | t }}</th><th>{{ 'suggest.to' | t }}</th></tr></thead>
            <tbody>
              @for (c of rows(s); track c.field) {
                <tr data-testid="change"><td>{{ c.field }}</td><td class="old">{{ c.from }}</td><td class="new">{{ c.to }}</td></tr>
              }
            </tbody>
          </table>
          @if (s.note) { <p class="muted" data-testid="note">{{ s.note }}</p> }
          @if (s.status === 'rejected' && s.rejectReason) { <p class="muted" data-testid="why">{{ 'suggest.rejectedFor' | t }}: {{ s.rejectReason }}</p> }
          @if (s.status === 'pending') {
            <div class="row">
              <p-button size="small" [label]="'suggest.approve' | t" (onClick)="approve(s)" data-testid="approve" />
              <p-button size="small" severity="danger" [outlined]="true" [label]="'suggest.reject' | t" (onClick)="askReject(s)" data-testid="reject" />
            </div>
          }
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />

    <p-dialog [visible]="rejecting() !== null" (visibleChange)="$event || cancelReject()" [modal]="true" [header]="'suggest.reject' | t" [style]="{ width: '28rem' }">
      <label for="sr">{{ 'suggest.reason' | t }}</label>
      <textarea pTextarea id="sr" rows="4" [(ngModel)]="reason" [maxlength]="reasonMax" data-testid="reject-text"></textarea>
      @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e | t }}</p-message> }
      <ng-template #footer>
        <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="cancelReject()" />
        <p-button severity="danger" [label]="'suggest.reject' | t" (onClick)="confirmReject()" data-testid="reject-confirm" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-bottom: 0.75rem; }
    .sep { width: 1px; height: 1.5rem; background: var(--p-content-border-color, #ddd); margin: 0 0.4rem; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.75rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.75rem; display: grid; gap: 0.5rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .chg { width: 100%; border-collapse: collapse; }
    .chg th, .chg td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .old { color: var(--p-red-600, #dc2626); text-decoration: line-through; }
    .new { color: var(--p-green-700, #15803d); font-weight: 600; }
    textarea { width: 100%; }
  `,
})
export class Suggestions implements OnInit {
  private readonly api = inject(SuggestionsApi);
  private readonly i18n = inject(I18nService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly reasonMax = MAX_REASON;
  protected readonly statuses = SUGGESTION_STATUSES;
  protected readonly types = ['', ...SUGGESTION_TYPES];
  protected readonly rows = changeRows;
  protected readonly status = signal<string>('pending');
  protected readonly type = signal<string>('');
  protected readonly items = signal<Suggestion[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly rejecting = signal<Suggestion | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected reason = '';

  protected sev(s: string): 'info' | 'success' | 'danger' { return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : 'info'; }

  ngOnInit(): void { this.load(); }

  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.load(); }
  setType(t: string): void { this.type.set(this.type() === t ? '' : t); this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  approve(s: Suggestion): void { this.decide(s, true, ''); }
  askReject(s: Suggestion): void { this.reason = ''; this.formError.set(null); this.rejecting.set(s); }
  cancelReject(): void { this.rejecting.set(null); }
  confirmReject(): void {
    const s = this.rejecting();
    if (!s) return;
    const err = validateReview(false, this.reason);
    if (err) return this.formError.set(err);
    this.decide(s, false, this.reason);
  }

  private decide(s: Suggestion, approve: boolean, reason: string): void {
    this.notice.set(null);
    this.api.review(s.id, approve, reason).subscribe({
      next: () => { this.rejecting.set(null); this.notice.set({ severity: 'success', text: this.i18n.t(approve ? 'suggest.approved' : 'suggest.rejected') }); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.rejecting.set(null);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.load();
      },
    });
  }

  private load(): void {
    this.api.list(this.status(), this.type(), this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
