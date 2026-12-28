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
import { DistrictApi, JOINT_STATUSES, JointVisit } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { InitialsPipe } from '../../../shared/initials.pipe';

const PAGE_SIZE = 20;

/** A proposed time must be a real date and time that has not passed. */
export function validProposal(value: string, now: number = Date.now()): boolean {
  const t = Date.parse(value);
  return !Number.isNaN(t) && t > now;
}

/** Doctors ask for the manager through the rep. Confirming adds the visit to both plans; the manager can also propose another time. */
@Component({
  selector: 'app-joint-visits',
  imports: [InitialsPipe, FormsModule, Button, Dialog, Message, Paginator, TPipe, EmptyState, ErrorState, Skeleton, StatusChip, Columns],
  templateUrl: './joint-visits.html',
  styleUrl: './joint-visits.scss',
})
export class JointVisits implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly statuses = JOINT_STATUSES;
  protected readonly status = signal<string>('pending');
  protected readonly items = signal<JointVisit[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly proposing = signal<JointVisit | null>(null);
  protected readonly proposeError = signal<string | null>(null);
  protected proposal = '';

  ngOnInit(): void { this.load(); }
  setStatus(s: string): void { this.status.set(s); this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  load(): void {
    this.loadFailed.set(false);
    this.api.jointVisits(this.status(), this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  confirm(j: JointVisit): void { this.run(this.api.confirmJoint(j.id), 'district.joint.confirmed'); }
  askPropose(j: JointVisit): void { this.proposal = ''; this.proposeError.set(null); this.proposing.set(j); }
  propose(): void {
    const j = this.proposing();
    if (!j) return;
    if (!validProposal(this.proposal)) return this.proposeError.set('district.joint.errTime');
    this.run(this.api.proposeJoint(j.id, new Date(this.proposal).toISOString()), 'district.joint.proposed');
  }

  private run(call: ReturnType<DistrictApi['confirmJoint']>, doneKey: string): void {
    this.busy.set(true); this.notice.set(null);
    call.subscribe({
      next: () => { this.busy.set(false); this.proposing.set(null); this.notice.set({ severity: 'success', text: this.i18n.t(doneKey) }); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false); this.proposing.set(null);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.load();
      },
    });
  }

  protected when(iso: string): string {
    return new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  }
  protected sev(s: string): 'success' | 'info' { return s === 'confirmed' ? 'success' : 'info'; }
}
