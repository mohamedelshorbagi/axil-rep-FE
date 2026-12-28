import { Icon } from '../../../shared/icon/icon';
import { StatusChip } from '../../../shared/status/status';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import {
  DraftDay, DraftItem, Plan, PlanOptions, PlansApi, REASON_MAX, countChanges, isOutside, isoDay, toContent, toDraft, totalChanges, validateDraft, validateReject,
} from '../../../core/plans/plans.api';
import { statusSeverity } from '../plans/plans';

/** The server's own words for a refused action (400, 403, 404 or 409), or null. */
function apiMessage(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse) || ![400, 403, 404, 409].includes(e.status)) return null;
  const m = (e.error as { error?: unknown } | null)?.error;
  return typeof m === 'string' ? m : null;
}

/** One rep's plan for a week: the numbers, the days and visits, approve (with changes), send back with a reason, and what happened to it. */
@Component({
  selector: 'app-plan-review',
  imports: [FormsModule, DatePipe, RouterLink, Button, Dialog, InputText, Message, Tag, Textarea, TPipe, StatusChip, Icon],
  templateUrl: './plan-review.html',
  styleUrl: './plan-review.scss',
})
export class PlanReview implements OnInit {
  private readonly api = inject(PlansApi);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nService);

  protected readonly reasonMax = REASON_MAX;
  protected readonly sev = statusSeverity;
  protected readonly plan = signal<Plan | null>(null);
  protected readonly options = signal<PlanOptions | null>(null);
  protected readonly draft = signal<DraftDay[] | null>(null);
  protected readonly editing = signal(false);
  protected readonly selectedDay = signal('');
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly rejectError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected pick = '';
  protected pickTime = '09:00';
  protected reason = '';
  /** bumped when a reason is typed so the computed values re-read the draft */
  private readonly tick = signal(0);

  /** the days the page shows: the plan as sent, or the manager's draft while editing */
  protected readonly shownDays = computed<DraftDay[]>(() => { this.tick(); return this.draft() ?? (this.plan() ? toDraft(this.plan()!) : []); });
  protected readonly currentDay = computed(() => this.shownDays().find((d) => d.day === this.selectedDay()) ?? this.shownDays()[0] ?? null);
  protected readonly changeCount = computed(() => { this.tick(); const p = this.plan(); const d = this.draft(); return p && d ? totalChanges(countChanges(p, d)) : 0; });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.api.get(id).subscribe({
      next: (p) => { this.plan.set(p); this.selectedDay.set(p.days[0]?.day ?? ''); },
      error: () => this.loadFailed.set(true),
    });
    this.api.options(id).subscribe({ next: (o) => this.options.set(o), error: () => undefined });
  }

  /** The stored visit behind a row, with who joined it. */
  protected stored(key: string) { return this.plan()?.days.flatMap((d) => d.items).find((i) => i.id === key); }
  protected cancelledVisits() { return this.plan()?.days.flatMap((d) => d.items.filter((i) => i.cancelled)) ?? []; }
  protected dayName(day: string): string { return this.i18n.t(`doctors.day.${isoDay(day)}`); }
  protected touch(): void { this.tick.update((n) => n + 1); }
  protected classACoverage(p: Plan): string { return p.stats.classATotal === 0 ? '–' : `${Math.round((p.stats.classACovered / p.stats.classATotal) * 100)}%`; }

  private doctorOf(i: DraftItem) { return this.options()?.doctors.find((d) => d.id === i.doctorId); }

  /** The visit window the doctor allows ("10:00-14:00"), or null. */
  protected windowOf(i: DraftItem): string | null {
    const d = this.doctorOf(i);
    return d?.visitFrom && d.visitTo ? `${d.visitFrom}-${d.visitTo}` : null;
  }

  /** Outside the doctor's usual hours: what the plan stored, or what the manager's edit now makes it. */
  protected outside(d: DraftDay, i: DraftItem): boolean {
    const doc = this.doctorOf(i);
    return this.editing() || !this.plan() ? isOutside(doc, d.day, i.time) : (this.plan()!.days.find((x) => x.day === d.day)?.items.find((x) => x.id === i.key)?.outsideHours ?? false);
  }

  protected addable(d: DraftDay): { id: string; label: string }[] {
    const o = this.options();
    if (!o) return [];
    const onDay = new Set(d.items.map((i) => i.doctorId ?? i.pharmacyId));
    return [
      ...o.doctors.filter((x) => !onDay.has(x.id)).map((x) => ({ id: x.id, label: x.name })),
      ...o.pharmacies.filter((x) => !onDay.has(x.id)).map((x) => ({ id: x.id, label: `${x.name} (${this.i18n.t('plans.pharmacy')})` })),
    ];
  }

  startEdit(): void {
    this.draft.set(toDraft(this.plan()!));
    this.editing.set(true);
    this.formError.set(null);
  }

  stopEdit(): void {
    this.draft.set(null);
    this.editing.set(false);
    this.formError.set(null);
  }

  setTime(i: DraftItem, time: string): void {
    i.time = time;
    this.touch();
  }

  remove(d: DraftDay, i: DraftItem): void {
    d.items = d.items.filter((x) => x !== i);
    this.touch();
  }

  add(d: DraftDay): void {
    const o = this.options();
    if (!o || !this.pick) return;
    const doc = o.doctors.find((x) => x.id === this.pick);
    const ph = o.pharmacies.find((x) => x.id === this.pick);
    const item: DraftItem = { key: `new-${Date.now()}-${d.items.length}`, time: this.pickTime, doctorId: doc?.id ?? null, pharmacyId: ph?.id ?? null, name: doc?.name ?? ph?.name ?? '', classCode: doc?.classCode ?? null, reason: '' };
    d.items = [...d.items, item].sort((a, b) => a.time.localeCompare(b.time));
    this.pick = '';
    this.touch();
  }

  approve(): void {
    const p = this.plan();
    if (!p || this.busy()) return;
    const days = this.draft();
    let changes = null;
    if (days && this.changeCount() > 0) {
      const bad = validateDraft(days, this.options());
      this.formError.set(bad);
      if (bad) return;
      changes = toContent(days);
    }
    this.busy.set(true);
    this.api.approve(p.id, changes).subscribe({
      next: (u) => { this.busy.set(false); this.applied(u, changes ? 'plans.approvedChangesOk' : 'plans.approvedOk'); },
      error: (e: unknown) => this.fail(e),
    });
  }

  openReject(): void {
    this.reason = '';
    this.rejectError.set(null);
    this.serverError.set(null);
    this.rejecting.set(true);
  }

  closeReject(): void { this.rejecting.set(false); }

  reject(): void {
    const p = this.plan();
    const bad = validateReject(this.reason);
    this.rejectError.set(bad);
    this.serverError.set(null);
    if (!p || bad || this.busy()) return;
    this.busy.set(true);
    this.api.reject(p.id, this.reason).subscribe({
      next: (u) => { this.busy.set(false); this.rejecting.set(false); this.applied(u, 'plans.rejectedOk'); },
      error: (e: unknown) => { this.busy.set(false); this.serverError.set(apiMessage(e) ?? this.i18n.t('orders.err.failed')); },
    });
  }

  private applied(u: Plan, key: string): void {
    this.plan.set(u);
    this.stopEdit();
    this.notice.set({ severity: 'success', text: this.i18n.t(key) });
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.notice.set({ severity: 'error', text: apiMessage(e) ?? this.i18n.t('orders.err.failed') });
  }
}
