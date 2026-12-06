import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { AuthService } from '../../core/auth/auth.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { NotificationsApi, SmsCount, SmsMessage, reportRows } from '../../core/notifications/notifications.api';

const PAGE_SIZE = 20;

/** SMS counts by message type, and the failed messages that can be sent again. */
@Component({
  selector: 'app-sms-report',
  imports: [FormsModule, DatePipe, Button, Message, Paginator, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'sms.title' | t }}</h1><p class="muted">{{ 'sms.subtitle' | t }}</p></div></header>

    <div class="bar">
      <label><span class="muted">{{ 'sms.from' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="from" (ngModelChange)="reload()" data-testid="from" /></label>
      <label><span class="muted">{{ 'sms.to' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="to" (ngModelChange)="reload()" data-testid="to" /></label>
    </div>

    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (notice()) { <p-message [severity]="notice() === 'sms.resent' ? 'success' : 'warn'" data-testid="notice">{{ notice()! | t }}</p-message> }

    <div class="scroll">
      <table class="tbl" data-testid="report">
        <thead><tr><th>{{ 'sms.type' | t }}</th>@for (s of columns; track s) { <th class="r">{{ 'sms.status.' + s | t }}</th> }<th class="r">{{ 'sms.total' | t }}</th></tr></thead>
        <tbody>
          @for (row of rows(); track row.eventType) {
            <tr data-testid="row">
              <td><bdi dir="ltr">{{ row.eventType }}</bdi></td>
              @for (s of columns; track s) { <td class="r" [class.bad]="s === 'failed' && row.failed > 0">{{ row[s] }}</td> }
              <td class="r">{{ row.total }}</td>
            </tr>
          } @empty {
            <tr><td [attr.colspan]="columns.length + 2" class="muted" data-testid="empty">{{ 'sms.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    <h2>{{ 'sms.failedTitle' | t }}</h2>
    @if (messages().length === 0) { <p class="muted" data-testid="no-failed">{{ 'sms.noFailed' | t }}</p> }
    @else {
      <div class="scroll">
        <table class="tbl">
          <thead><tr><th>{{ 'sms.phone' | t }}</th><th>{{ 'sms.type' | t }}</th><th>{{ 'sms.reason' | t }}</th><th class="r">{{ 'sms.attempts' | t }}</th><th>{{ 'sms.created' | t }}</th><th></th></tr></thead>
          <tbody>
            @for (m of messages(); track m.id) {
              <tr data-testid="failed-message">
                <td><bdi dir="ltr">{{ m.recipientPhone }}</bdi></td>
                <td><bdi dir="ltr">{{ m.eventType }}</bdi></td>
                <td>{{ m.error }}</td>
                <td class="r">{{ m.attempts }}</td>
                <td><bdi dir="ltr">{{ m.createdAt | date: 'short' }}</bdi></td>
                <td>@if (canResend) { <p-button size="small" [outlined]="true" [label]="'sms.resend' | t" [disabled]="sending() === m.id" (onClick)="resend(m)" data-testid="resend" /> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" />
    }
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 1rem; margin-block-end: 0.75rem; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.5rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .bad { color: var(--p-red-600, #dc2626); font-weight: 600; }
    h2 { margin-block: 1.5rem 0.5rem; font-size: 1.1rem; }
  `,
})
export class SmsReport implements OnInit {
  private readonly api = inject(NotificationsApi);
  protected readonly canResend = inject(AuthService).hasPermission('sms.resend');
  protected readonly pageSize = PAGE_SIZE;
  protected readonly columns = ['queued', 'sent', 'delivered', 'failed'] as const;
  protected readonly counts = signal<SmsCount[]>([]);
  protected readonly rows = computed(() => reportRows(this.counts()));
  protected readonly messages = signal<SmsMessage[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly failed = signal(false);
  protected readonly sending = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected from = '';
  protected to = '';

  ngOnInit(): void { this.load(); }

  reload(): void {
    this.first.set(0);
    this.notice.set(null);
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  resend(m: SmsMessage): void {
    if (this.sending()) return;
    this.sending.set(m.id);
    this.notice.set(null);
    this.api.resend(m.id).subscribe({
      next: () => { this.sending.set(null); this.notice.set('sms.resent'); this.load(); },
      // 404 means it is no longer failed (someone else, or the retry job, sent it).
      error: (e: { status?: number }) => {
        this.sending.set(null);
        this.notice.set(e.status === 404 ? 'sms.notFailed' : 'sms.resendFailed');
        this.load();
      },
    });
  }

  private load(): void {
    this.failed.set(false);
    this.api.smsReport(this.from, this.to).subscribe({ next: (r) => this.counts.set(r), error: () => this.failed.set(true) });
    this.api.smsFailed(this.from, this.to, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.messages.set(r.items); this.total.set(r.total); },
      error: () => this.failed.set(true),
    });
  }
}
