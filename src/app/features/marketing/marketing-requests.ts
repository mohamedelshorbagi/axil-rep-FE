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
  templateUrl: './marketing-requests.html',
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
