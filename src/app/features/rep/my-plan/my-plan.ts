import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState } from '../../../shared/state/state';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable, concatMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { DraftDay, DraftItem, PlanContent, PlanItem, PlanOptions, TIME, isOutside, toContent, toDraft, validateDraft } from '../../../core/plans/plans.api';
import { formatDay, weekNumber } from '../../../core/rep/rep-view';
import { PlanOption, PlanWeek, RepApi, RepVisit, addDays, localDay, serverMessage, weekOf } from '../../../core/rep/rep.api';
import { Icon } from '../../../shared/icon/icon';

/** Seven days of a week, filled from the saved plan; a day without one starts as a field day. */
export function draftWeek(week: PlanWeek): DraftDay[] {
  const saved = week.plan ? toDraft(week.plan) : [];
  return [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const day = addDays(week.weekStart, n);
    return saved.find((d) => d.day === day) ?? { day, dayType: 'field', note: null, items: [] };
  });
}

/**
 * The rep's weekly plan: build it day by day, let the server propose routes, or copy another week; save it and
 * send it to the manager. A sent plan is read only until the manager decides.
 */
@Component({
  selector: 'app-rep-plan',
  imports: [FormsModule, Button, Message, Tag, TPipe, Icon, EmptyState, ErrorState, StatusChip],
  templateUrl: './my-plan.html',
})
export class RepPlan implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  /** District and area managers record their own visits here, without GPS. */
  protected readonly isManager = this.auth.hasRole('district_manager') || this.auth.hasRole('area_manager');
  /** The planned visit being moved or cancelled. */
  protected readonly changing = signal<{ id: string; mode: 'move' | 'cancel' } | null>(null);
  protected newDay = '';
  protected newTime = '';
  protected changeReason = '';
  private readonly saved = computed(() => new Map((this.week()?.plan?.days ?? []).flatMap((d) => d.items.map((i) => [i.id, i] as const))));
  protected readonly cancelled = computed(() => (this.week()?.plan?.days ?? []).flatMap((d) => d.items.filter((i) => i.cancelled)));
  protected readonly lang = this.i18n.lang;
  protected readonly weeks = signal<PlanWeek[]>([]);
  protected readonly weekStart = signal('');
  protected readonly week = computed(() => this.weeks().find((w) => w.weekStart === this.weekStart()) ?? null);
  protected readonly options = signal<PlanOptions | null>(null);
  protected readonly days = signal<DraftDay[]>([]);
  protected readonly suggestions = signal<PlanOption[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error' | 'warn'; text: string } | null>(null);
  protected readonly editable = computed(() => !['submitted', 'approved'].includes(this.week()?.plan?.status ?? ''));
  /** The server gave this account nobody to visit, so the add-a-visit lists have no names. */
  protected readonly nobody = computed(() => {
    const o = this.options();
    return !!o && o.doctors.length === 0 && o.pharmacies.length === 0;
  });
  protected readonly visitCount = computed(() => this.days().reduce((n, d) => n + d.items.length, 0));
  protected readonly todayDay = localDay();
  /** The rep chose to fill an empty week by hand. */
  protected readonly scratch = signal(false);
  protected readonly choosing = computed(() => !!this.week() && !this.week()!.plan && !this.scratch() && this.visitCount() === 0);
  /** Plan items of the shown week that already have a completed visit. */
  protected readonly visited = signal<ReadonlySet<string>>(new Set());
  protected readonly heading = computed(() => (this.weekStart() ? `${this.i18n.t('rep.plan.week')} ${weekNumber(this.weekStart())}` : this.i18n.t('menu.myPlan')));
  private readonly asked = inject(ActivatedRoute).snapshot.queryParamMap.get('week');
  protected perDay = 6;
  private nextKey = 0;

  ngOnInit(): void {
    this.api.planOptions().subscribe({ next: (o) => this.options.set(o), error: () => this.failed.set(true) });
    this.load();
  }

  protected dayName(day: string): string { return formatDay(day, this.lang(), { weekday: 'short', day: 'numeric' }); }
  protected range(start: string): string {
    const short = (day: string) => formatDay(day, this.lang(), { day: 'numeric', month: 'short' });
    return start ? `${short(start)} – ${short(addDays(start, 6))}` : '';
  }
  protected relative(start: string): string | null {
    const is = (day: string) => weekOf([{ weekStart: start, plan: null }], day) !== null;
    return is(this.todayDay) ? 'rep.plan.thisWeek' : is(addDays(this.todayDay, 7)) ? 'rep.plan.nextWeek' : is(addDays(this.todayDay, -7)) ? 'rep.plan.lastWeek' : null;
  }
  protected dayTypeName(code: string): string {
    const type = this.options()?.dayTypes.find((t) => t.code === code);
    return type ? (this.lang() === 'ar' ? type.nameAr : type.nameEn) : code;
  }
  protected allowsVisits(code: string): boolean { return this.options()?.dayTypes.find((t) => t.code === code)?.allowsVisits ?? code === 'field'; }
  protected outside(i: DraftItem, day: string): boolean { return isOutside(this.options()?.doctors.find((d) => d.id === i.doctorId), day, i.time); }
  protected touch(): void { this.days.update((d) => [...d]); }

  /** The stored visit behind a row, with who joined it; nothing for a row not saved yet. */
  protected stored(key: string): PlanItem | undefined { return this.saved().get(key); }
  /** A sent or approved plan is changed one visit at a time, and a made visit no longer changes. */
  protected changeable(key: string): boolean {
    const i = this.stored(key);
    return !!i && !this.editable() && !i.done && !this.visited().has(key);
  }
  protected canMarkDone(i: DraftItem, day: string): boolean {
    const s = this.stored(i.key);
    return this.isManager && !!s && !!s.doctorId && !s.done && day <= this.todayDay;
  }
  askChange(i: DraftItem, day: string, mode: 'move' | 'cancel'): void {
    this.newDay = day;
    this.newTime = i.time;
    this.changeReason = '';
    this.changing.set({ id: i.key, mode });
  }
  closeChange(): void { this.changing.set(null); }
  sendChange(): void {
    const c = this.changing();
    const reason = this.changeReason.trim();
    if (!c) return;
    if (!reason) { this.notice.set({ severity: 'error', text: this.i18n.t('visit.reasonNeeded') }); return; }
    if (c.mode === 'move' && !TIME.test(this.newTime)) { this.notice.set({ severity: 'error', text: this.i18n.t('plans.err.time') }); return; }
    this.run(c.mode === 'move' ? this.api.moveVisit(c.id, this.newDay, this.newTime, reason) : this.api.cancelVisit(c.id, reason),
      c.mode === 'move' ? 'visit.moved' : 'visit.cancelledOk');
  }
  markDone(i: DraftItem): void {
    this.run(this.api.markVisitDone(i.key), 'visit.doneOk');
  }

  open(weekStart: string): void {
    this.changing.set(null);
    this.weekStart.set(weekStart);
    this.suggestions.set(null);
    this.notice.set(null);
    this.scratch.set(false);
    this.visited.set(new Set());
    const w = this.week();
    this.days.set(w ? draftWeek(w) : []);
    if (w?.plan?.status === 'approved' && w.weekStart <= this.todayDay) this.loadVisited(w.weekStart);
  }

  private loadVisited(start: string): void {
    this.api.visits({ from: start, to: addDays(start, 6), status: 'completed' }, 100).subscribe({
      next: (p) => this.visited.set(new Set((p.items as RepVisit[]).map((v) => v.planItemId).filter((id): id is string => !!id))),
      error: () => undefined,
    });
  }

  dayTypeChanged(d: DraftDay): void {
    if (!this.allowsVisits(d.dayType)) d.items = [];
    this.touch();
  }

  add(d: DraftDay, value: string): void {
    const [kind, id] = value.split(':');
    const doctor = kind === 'd' ? this.options()?.doctors.find((x) => x.id === id) : undefined;
    const pharmacy = kind === 'p' ? this.options()?.pharmacies.find((x) => x.id === id) : undefined;
    if (!doctor && !pharmacy) return;
    // an hour after the last visit of the day, or at the start of the doctor's window
    const last = d.items.at(-1)?.time;
    const time = last ? `${String(Math.min(Number(last.slice(0, 2)) + 1, 23)).padStart(2, '0')}${last.slice(2)}` : (doctor?.visitFrom ?? '10:00');
    d.items = [...d.items, {
      key: `new-${this.nextKey++}`, time, doctorId: doctor?.id ?? null, pharmacyId: pharmacy?.id ?? null,
      name: doctor?.name ?? pharmacy!.name, classCode: doctor?.classCode ?? null, reason: '',
    }];
    this.touch();
  }

  remove(d: DraftDay, item: DraftItem): void {
    d.items = d.items.filter((i) => i !== item);
    this.touch();
  }

  /** Puts a proposed route on the screen; nothing is stored until the rep saves. */
  use(o: PlanOption): void {
    const names = this.options();
    const content: PlanContent = o.content;
    this.days.set(this.days().map((day) => {
      const proposed = content.days.find((d) => d.day === day.day);
      if (!proposed) return { ...day, items: [] };
      return {
        day: day.day, dayType: proposed.dayType, note: proposed.note,
        items: proposed.items.map((i) => {
          const doctor = names?.doctors.find((x) => x.id === i.doctorId);
          return {
            key: `new-${this.nextKey++}`, time: i.time, doctorId: i.doctorId, pharmacyId: i.pharmacyId, classCode: doctor?.classCode ?? null,
            name: doctor?.name ?? names?.pharmacies.find((x) => x.id === i.pharmacyId)?.name ?? '', reason: i.outsideReason ?? '',
          };
        }),
      };
    }));
    this.suggestions.set(null);
    this.notice.set({ severity: 'warn', text: this.i18n.t('rep.plan.unsaved') });
  }

  suggest(): void {
    this.busy.set(true);
    this.api.generatePlans(this.weekStart(), this.perDay, true).subscribe({
      next: (g) => { this.busy.set(false); this.suggestions.set(g.options); },
      error: (e) => this.fail(e),
    });
  }

  copy(): void {
    this.run(this.api.copyWeek(this.weekStart(), addDays(this.weekStart(), -7)), 'rep.plan.copied');
  }

  save(): void {
    const content = this.content();
    if (content) this.run(this.api.savePlan(this.weekStart(), content), 'rep.plan.saved');
  }

  submit(): void {
    const content = this.content();
    // what is on the screen is what gets sent: save it first
    if (content) this.run(this.api.savePlan(this.weekStart(), content).pipe(concatMap(() => this.api.submitPlan(this.weekStart()))), 'rep.plan.submitted');
  }

  private content(): PlanContent | null {
    const problem = validateDraft(this.days(), this.options());
    if (problem) {
      this.notice.set({ severity: 'error', text: this.i18n.t(problem) });
      return null;
    }
    return toContent(this.days());
  }

  private run(action: Observable<unknown>, okKey: string): void {
    this.busy.set(true);
    this.notice.set(null);
    action.subscribe({
      next: () => { this.busy.set(false); this.load(() => this.notice.set({ severity: 'success', text: this.i18n.t(okKey) })); },
      error: (e) => this.fail(e),
    });
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.notice.set({ severity: 'error', text: serverMessage(e, this.i18n.t('orders.err.failed')) });
  }

  private load(after?: () => void): void {
    this.api.overview().subscribe({
      next: (o) => {
        this.weeks.set(o.weeks);
        const wanted = this.weekStart() || this.asked;
        const keep = o.weeks.some((w) => w.weekStart === wanted) ? wanted! : (weekOf(o.weeks, this.todayDay)?.weekStart ?? o.weeks[0]?.weekStart ?? '');
        this.open(keep);
        after?.();
      },
      error: () => this.failed.set(true),
    });
  }
}
