import { Columns } from '../../../shared/columns/columns';
import { EmptyState, Skeleton } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { AuthService } from '../../../core/auth/auth.service';
import { DistrictApi, MAX_REASON, validateDecision } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { InitialsPipe } from '../../../shared/initials.pipe';
import { MarketingApi } from '../../../core/marketing/marketing.api';
import { PlansApi } from '../../../core/plans/plans.api';
import { TargetsApi } from '../../../core/targets/targets.api';

export const KINDS = ['all', 'plan', 'expense', 'marketing', 'samples', 'joint'] as const;
export type Kind = (typeof KINDS)[number];

/** One thing waiting for the manager, whichever screen it came from. */
export interface Approval {
  key: string;
  kind: Exclude<Kind, 'all'>;
  id: string;
  from: string;
  /** Plain text built from API fields only. */
  text: string;
  /** Where the full screen for this item is. */
  route: string;
}

const PAGE = 50;

/**
 * Everything that needs a decision from the district manager in one list. It reads the same endpoints the dedicated screens use, so a decision made here
 * is the same decision made there. A source the manager has no permission for, or that fails to load, is left out; the others still show.
 */
@Component({
  selector: 'app-approvals',
  imports: [InitialsPipe, FormsModule, RouterLink, Button, Dialog, Message, Textarea, TPipe, EmptyState, Skeleton, Columns],
  templateUrl: './approvals.html',
  styleUrl: './approvals.scss',
})
export class Approvals implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly plans = inject(PlansApi);
  private readonly targets = inject(TargetsApi);
  private readonly marketing = inject(MarketingApi);
  private readonly district = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly kinds = KINDS;
  protected readonly maxReason = MAX_REASON;
  protected readonly kind = signal<Kind>('all');
  protected readonly items = signal<Approval[]>([]);
  protected readonly loaded = signal(false);
  protected readonly failedSources = signal(0);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly rejecting = signal<Approval | null>(null);
  protected readonly rejectError = signal<string | null>(null);
  protected reason = '';

  protected readonly shown = computed(() => this.items().filter((a) => this.kind() === 'all' || a.kind === this.kind()));
  protected readonly counts = computed(() => {
    const c: Partial<Record<string, number>> = { all: this.items().length };
    for (const a of this.items()) c[a.kind] = (c[a.kind] ?? 0) + 1;
    return c;
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    const has = (p: string) => this.auth.hasPermission(p);
    let failed = 0;
    const src = <T>(o: Observable<T>, fallback: T): Observable<T> => o.pipe(catchError(() => { failed++; return of(fallback); }));
    forkJoin([
      has('plans.review') ? src(this.plans.list('submitted', '', '', 0, PAGE).pipe(map((p) => p.items.map((x): Approval => ({
        key: `plan-${x.id}`, kind: 'plan', id: x.id, from: x.repName, text: `${x.weekStart} · ${x.visits}`, route: `/plans/${x.id}` })))), [] as Approval[]) : of([] as Approval[]),
      has('expenses.approve') ? src(this.targets.expenses('submitted', 0, PAGE).pipe(map((p) => p.items.map((x): Approval => ({
        key: `expense-${x.id}`, kind: 'expense', id: x.id, from: x.repName, text: `${this.i18n.lang() === 'ar' ? x.typeNameAr : x.typeNameEn} · ${x.amount.toFixed(2)}`, route: '/expenses' })))), [] as Approval[]) : of([] as Approval[]),
      has('marketing.manage') ? src(this.marketing.list('pending', 0, PAGE).pipe(map((p) => p.items.map((x): Approval => ({
        key: `marketing-${x.id}`, kind: 'marketing', id: x.id, from: x.repName, text: `${x.activity} · ${x.doctorName} · ${x.requestedAmount.toFixed(2)}`, route: '/marketing' })))), [] as Approval[]) : of([] as Approval[]),
      has('samples.manage') ? src(this.district.sampleRequests('pending', 0, PAGE).pipe(map((p) => p.items.map((x): Approval => ({
        key: `samples-${x.id}`, kind: 'samples', id: x.id, from: x.repName, text: `${x.productName} × ${x.units}`, route: '/samples/requests' })))), [] as Approval[]) : of([] as Approval[]),
      has('joint_visits.manage') ? src(this.district.jointVisits('pending', 0, PAGE).pipe(map((p) => p.items.map((x): Approval => ({
        key: `joint-${x.id}`, kind: 'joint', id: x.id, from: x.repName, text: x.doctorName, route: '/joint-visits' })))), [] as Approval[]) : of([] as Approval[]),
    ]).subscribe((lists) => { this.items.set(lists.flat()); this.failedSources.set(failed); this.loaded.set(true); });
  }

  setKind(k: Kind): void { this.kind.set(k); }

  /** Plans are decided on their own screen (the manager may change visits first); the rest can be decided here. */
  protected decidesHere(a: Approval): boolean { return a.kind !== 'plan'; }
  protected canReject(a: Approval): boolean { return a.kind !== 'plan' && a.kind !== 'joint'; }

  approve(a: Approval): void { this.decide(a, true, ''); }
  askReject(a: Approval): void { this.reason = ''; this.rejectError.set(null); this.rejecting.set(a); }
  reject(): void {
    const a = this.rejecting();
    if (!a) return;
    const err = validateDecision(false, this.reason);
    if (err) return this.rejectError.set(err);
    this.decide(a, false, this.reason);
  }

  private call(a: Approval, approve: boolean, reason: string): Observable<unknown> {
    switch (a.kind) {
      case 'expense': return this.targets.decide(a.id, approve, reason);
      case 'marketing': return this.marketing.decide(a.id, approve, reason);
      case 'samples': return this.district.decideSampleRequest(a.id, approve, reason);
      default: return this.district.confirmJoint(a.id);
    }
  }

  private decide(a: Approval, approve: boolean, reason: string): void {
    this.busy.set(true); this.notice.set(null);
    this.call(a, approve, reason).subscribe({
      next: () => {
        this.busy.set(false); this.rejecting.set(null);
        this.items.update((l) => l.filter((x) => x.key !== a.key));
        this.notice.set({ severity: 'success', text: this.i18n.t(approve ? 'district.appr.approved' : 'district.appr.rejected') });
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false); this.rejecting.set(null);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
        this.load();
      },
    });
  }
}
