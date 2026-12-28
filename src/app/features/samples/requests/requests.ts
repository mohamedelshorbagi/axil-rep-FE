import { Columns } from '../../../shared/columns/columns';
import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Textarea } from 'primeng/textarea';
import { DistrictApi, MAX_REASON, REQUEST_STATUSES, SampleRequest, validateDecision } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { InitialsPipe } from '../../../shared/initials.pipe';

const PAGE_SIZE = 20;

/** Reps ask for extra samples when they run low. Approving adds the units to the rep's bag; rejecting needs a reason the rep will see. */
@Component({
  selector: 'app-sample-requests',
  imports: [InitialsPipe, FormsModule, Button, Dialog, Message, Paginator, Textarea, TPipe, EmptyState, ErrorState, Skeleton, StatusChip, Columns],
  templateUrl: './requests.html',
  styleUrl: './requests.scss',
})
export class SampleRequests implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly statuses = REQUEST_STATUSES;
  protected readonly status = signal<string>('pending');
  protected readonly items = signal<SampleRequest[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly rejecting = signal<SampleRequest | null>(null);
  protected readonly rejectError = signal<string | null>(null);
  protected reason = '';

  ngOnInit(): void { this.load(); }
  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  load(): void {
    this.loadFailed.set(false);
    this.api.sampleRequests(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  approve(r: SampleRequest): void { this.decide(r, true, '', 'district.reqs.approved'); }
  askReject(r: SampleRequest): void { this.reason = ''; this.rejectError.set(null); this.rejecting.set(r); }
  reject(): void {
    const r = this.rejecting();
    if (!r) return;
    const err = validateDecision(false, this.reason);
    if (err) return this.rejectError.set(err);
    this.decide(r, false, this.reason, 'district.reqs.rejected');
  }

  private decide(r: SampleRequest, approve: boolean, reason: string, doneKey: string): void {
    this.busy.set(true); this.notice.set(null);
    this.api.decideSampleRequest(r.id, approve, reason).subscribe({
      next: () => { this.busy.set(false); this.rejecting.set(null); this.notice.set({ severity: 'success', text: this.i18n.t(doneKey) }); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false); this.rejecting.set(null);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.load();
      },
    });
  }

  protected sev(s: string): 'info' | 'success' | 'danger' { return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : 'info'; }
  /** A rep with almost nothing left is the reason to approve quickly. */
  protected low(r: SampleRequest): boolean { return r.leftInBag < 10; }
}
