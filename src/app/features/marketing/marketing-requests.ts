import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { AuthService } from '../../core/auth/auth.service';
import { Doctor, DoctorsApi } from '../../core/doctors/doctors.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  MAX_ACTIVITY, MAX_DETAILS, MAX_NOTE, MAX_REASON, MarketingApi, MarketingRequest, RequestDraft, STATUSES, Spend, emptyDraft, requestActions, validateDecision, validateDraft, validateSpend,
} from '../../core/marketing/marketing.api';

const PAGE_SIZE = 20;

/** Marketing activity requests. A rep (marketing.request) asks for money for a doctor, cancels while pending and records spend once approved; a manager (marketing.manage) approves or rejects with a reason. */
@Component({
  selector: 'app-marketing-requests',
  imports: [FormsModule, Button, Dialog, InputText, Message, Paginator, Tag, Textarea, TPipe],
  template: `
    <header class="page-head">
      <div><h1>{{ 'marketing.title' | t }}</h1><p class="muted">{{ 'marketing.subtitle' | t }}</p></div>
      @if (canRequest()) { <p-button [label]="'marketing.new' | t" (onClick)="startNew()" data-testid="new" /> }
    </header>
    <div class="tabs">
      @for (s of statuses; track s) {
        <p-button size="small" [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" [label]="'marketing.status.' + s | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + s" />
      }
    </div>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'marketing.empty' | t }}</p> }

    <ul class="list">
      @for (x of items(); track x.id) {
        <li class="card" data-testid="request">
          <div class="row">
            <strong data-testid="activity">{{ x.activity }}</strong>
            <span>{{ x.doctorName }}</span>
            @if (canManage()) { <span class="muted" data-testid="rep">{{ x.repName }}</span> }
            <strong class="ltr" data-testid="amount">{{ x.requestedAmount.toFixed(2) }}</strong>
            <p-tag [severity]="sev(x.status)" [value]="'marketing.status.' + x.status | t" />
          </div>
          @if (x.details) { <p class="muted">{{ x.details }}</p> }
          @if (x.status === 'approved') { <p class="muted" data-testid="spent">{{ 'marketing.spent' | t }}: <span class="ltr">{{ x.spentTotal.toFixed(2) }}</span></p> }
          @if (x.status === 'rejected' && x.rejectReason) { <p data-testid="why">{{ 'returns.rejectedFor' | t }}: {{ x.rejectReason }}</p> }
          <div class="row">
            @if (canManage() && actions(x.status).decide) {
              <p-button size="small" [label]="'returns.approve' | t" [disabled]="busy()" (onClick)="approve(x)" data-testid="approve" />
              <p-button size="small" severity="danger" [outlined]="true" [label]="'returns.reject' | t" (onClick)="askReject(x)" data-testid="reject" />
            }
            @if (canRequest() && actions(x.status).cancel) { <p-button size="small" severity="secondary" [label]="'common.cancel' | t" [disabled]="busy()" (onClick)="cancel(x)" data-testid="cancel" /> }
            @if (canRequest() && actions(x.status).spend) { <p-button size="small" severity="secondary" [label]="'marketing.addSpend' | t" (onClick)="askSpend(x)" data-testid="spend" /> }
            @if (x.status === 'approved') { <p-button size="small" [text]="true" [label]="'marketing.spends' | t" (onClick)="showSpends(x)" data-testid="spends" /> }
          </div>
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />

    <p-dialog [visible]="form() !== null" (visibleChange)="$event || form.set(null)" [modal]="true" [header]="'marketing.new' | t" [style]="{ width: '30rem' }">
      @if (form(); as f) {
        <div class="grid">
          <label>{{ 'marketing.doctor' | t }}
            <input pInputText [(ngModel)]="doctorSearch" (ngModelChange)="findDoctors()" class="ltr" data-testid="doctor-search" />
          </label>
          <select [(ngModel)]="f.doctorId" data-testid="doctor">
            <option value="">—</option>
            @for (d of doctors(); track d.id) { <option [value]="d.id">{{ d.fullName }}</option> }
          </select>
          <label>{{ 'marketing.activity' | t }} <input pInputText [(ngModel)]="f.activity" [maxlength]="maxActivity" data-testid="activity-input" /></label>
          <label>{{ 'marketing.details' | t }} <textarea pTextarea rows="3" [(ngModel)]="f.details" [maxlength]="maxDetails" data-testid="details"></textarea></label>
          <label>{{ 'marketing.plannedDate' | t }} <input type="date" [(ngModel)]="f.plannedDate" class="ltr" /></label>
          <label>{{ 'marketing.requestedAmount' | t }} <input type="number" min="0" step="0.01" [(ngModel)]="f.requestedAmount" class="ltr" data-testid="amount-input" /></label>
          @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e | t }}</p-message> }
        </div>
      }
      <ng-template #footer>
        <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="form.set(null)" />
        <p-button [label]="'common.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save" />
      </ng-template>
    </p-dialog>

    <p-dialog [visible]="rejecting() !== null" (visibleChange)="$event || rejecting.set(null)" [modal]="true" [header]="'returns.reject' | t" [style]="{ width: '28rem' }">
      <textarea pTextarea rows="4" [(ngModel)]="reason" [maxlength]="maxReason" data-testid="reject-text"></textarea>
      @if (rejectError(); as e) { <p-message severity="error" data-testid="reject-error">{{ e | t }}</p-message> }
      <ng-template #footer>
        <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="rejecting.set(null)" />
        <p-button severity="danger" [label]="'returns.reject' | t" [disabled]="busy()" (onClick)="reject()" data-testid="reject-confirm" />
      </ng-template>
    </p-dialog>

    <p-dialog [visible]="spending() !== null" (visibleChange)="$event || spending.set(null)" [modal]="true" [header]="'marketing.addSpend' | t" [style]="{ width: '26rem' }">
      <div class="grid">
        <label>{{ 'marketing.requestedAmount' | t }} <input type="number" min="0" step="0.01" [(ngModel)]="spendAmount" class="ltr" data-testid="spend-amount" /></label>
        <label>{{ 'marketing.spentOn' | t }} <input type="date" [(ngModel)]="spentOn" class="ltr" data-testid="spend-date" /></label>
        <label>{{ 'marketing.note' | t }} <textarea pTextarea rows="2" [(ngModel)]="spendNote" [maxlength]="maxNote"></textarea></label>
        @if (spendError(); as e) { <p-message severity="error" data-testid="spend-error">{{ e | t }}</p-message> }
      </div>
      <ng-template #footer>
        <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="spending.set(null)" />
        <p-button [label]="'common.save' | t" [disabled]="busy()" (onClick)="saveSpend()" data-testid="spend-save" />
      </ng-template>
    </p-dialog>

    <p-dialog [visible]="viewing() !== null" (visibleChange)="$event || viewing.set(null)" [modal]="true" [header]="'marketing.spends' | t" [style]="{ width: '26rem' }">
      @if (spendList().length === 0) { <p class="muted">{{ 'marketing.noSpend' | t }}</p> }
      @for (s of spendList(); track s.id) { <p data-testid="spend-row"><strong class="ltr">{{ s.amount.toFixed(2) }}</strong> · <span class="ltr">{{ s.spentOn }}</span> {{ s.note }}</p> }
    </p-dialog>
  `,
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.75rem; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; display: grid; gap: 0.4rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .grid { display: grid; gap: 0.6rem; }
    .grid label { display: grid; gap: 0.2rem; }
    textarea { width: 100%; }
  `,
})
export class MarketingRequests implements OnInit {
  private readonly api = inject(MarketingApi);
  private readonly doctorsApi = inject(DoctorsApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly statuses = STATUSES;
  protected readonly maxActivity = MAX_ACTIVITY;
  protected readonly maxDetails = MAX_DETAILS;
  protected readonly maxReason = MAX_REASON;
  protected readonly maxNote = MAX_NOTE;
  protected readonly canManage = () => this.auth.hasPermission('marketing.manage');
  protected readonly canRequest = () => this.auth.hasPermission('marketing.request');
  protected readonly actions = requestActions;
  protected readonly status = signal<string>('pending');
  protected readonly items = signal<MarketingRequest[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly form = signal<RequestDraft | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly rejecting = signal<MarketingRequest | null>(null);
  protected readonly rejectError = signal<string | null>(null);
  protected readonly spending = signal<MarketingRequest | null>(null);
  protected readonly spendError = signal<string | null>(null);
  protected readonly viewing = signal<MarketingRequest | null>(null);
  protected readonly spendList = signal<Spend[]>([]);
  protected doctorSearch = '';
  protected reason = '';
  protected spendAmount: number | null = null;
  protected spentOn = '';
  protected spendNote = '';

  protected sev(s: string): 'info' | 'success' | 'danger' | 'secondary' { return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : s === 'cancelled' ? 'secondary' : 'info'; }

  ngOnInit(): void { this.load(); }
  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  startNew(): void { this.formError.set(null); this.doctorSearch = ''; this.doctors.set([]); this.form.set(emptyDraft()); this.findDoctors(); }
  findDoctors(): void {
    const f = { search: this.doctorSearch, areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
    this.doctorsApi.list(f, 0, 20).subscribe({ next: (p) => this.doctors.set(p.items), error: () => this.doctors.set([]) });
  }

  save(): void {
    const f = this.form();
    if (!f) return;
    const err = validateDraft(f);
    if (err) return this.formError.set(err);
    this.busy.set(true);
    this.api.create(f).subscribe({
      next: () => { this.busy.set(false); this.form.set(null); this.say('success', this.i18n.t('marketing.created')); this.status.set('pending'); this.first.set(0); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(null); this.say('error', this.msg(e)); this.form.set(null); },
    });
  }

  cancel(x: MarketingRequest): void { this.run(this.api.cancel(x.id), 'marketing.cancelled'); }
  approve(x: MarketingRequest): void { this.run(this.api.decide(x.id, true, ''), 'marketing.approved'); }
  askReject(x: MarketingRequest): void { this.reason = ''; this.rejectError.set(null); this.rejecting.set(x); }
  reject(): void {
    const x = this.rejecting();
    if (!x) return;
    const err = validateDecision(false, this.reason);
    if (err) return this.rejectError.set(err);
    this.rejecting.set(null);
    this.run(this.api.decide(x.id, false, this.reason), 'marketing.rejected');
  }

  askSpend(x: MarketingRequest): void { this.spendAmount = null; this.spentOn = ''; this.spendNote = ''; this.spendError.set(null); this.spending.set(x); }
  saveSpend(): void {
    const x = this.spending();
    if (!x) return;
    const err = validateSpend(this.spendAmount, this.spendNote, this.spentOn);
    if (err) return this.spendError.set(err);
    this.spending.set(null);
    this.run(this.api.addSpend(x.id, this.spendAmount!, this.spentOn, this.spendNote), 'marketing.spendSaved');
  }
  showSpends(x: MarketingRequest): void { this.spendList.set([]); this.viewing.set(x); this.api.spends(x.id).subscribe({ next: (s) => this.spendList.set(s), error: () => this.viewing.set(null) }); }

  private run(call: import('rxjs').Observable<unknown>, doneKey: string): void {
    this.busy.set(true); this.notice.set(null);
    call.subscribe({
      next: () => { this.busy.set(false); this.say('success', this.i18n.t(doneKey)); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.say('error', this.msg(e)); this.load(); },
    });
  }
  private say(severity: 'success' | 'error', text: string): void { this.notice.set({ severity, text }); }
  private msg(e: HttpErrorResponse): string { return (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed'); }

  private load(): void {
    this.api.list(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
