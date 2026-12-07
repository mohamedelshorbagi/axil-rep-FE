import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable, concatMap } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { DraftDay, DraftItem, PlanContent, PlanOptions, isOutside, toContent, toDraft, validateDraft } from '../../core/plans/plans.api';
import { formatDay, weekNumber } from '../../core/rep/rep-view';
import { PlanOption, PlanWeek, RepApi, RepVisit, addDays, localDay, serverMessage, weekOf } from '../../core/rep/rep.api';
import { Icon } from '../../shared/icon';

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
  imports: [FormsModule, Button, Message, Tag, TPipe, Icon],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ heading() }} <span class="muted" data-testid="count">· {{ visitCount() }} {{ 'plans.visitsShort' | t }}</span></h1>
        <p class="muted">{{ range(weekStart()) }}</p>
      </div>
      <div class="head-actions rp-row">
        @if (week()?.plan; as p) {
          <p-tag [value]="'plans.status.' + p.status | t" [severity]="p.status === 'approved' ? 'success' : p.status === 'rejected' ? 'danger' : 'info'" data-testid="status" />
        }
        @if (editable() && !choosing()) {
          <p-button size="small" severity="secondary" [label]="'rep.plan.copy' | t" [disabled]="busy()" (onClick)="copy()" data-testid="copy" />
          <select [(ngModel)]="perDay" [attr.aria-label]="'rep.plan.perDay' | t">@for (n of [4, 6, 8, 10]; track n) { <option [ngValue]="n">{{ n }}</option> }</select>
          <p-button size="small" severity="secondary" [label]="'rep.plan.suggest' | t" [disabled]="busy()" (onClick)="suggest()" data-testid="suggest" />
          <p-button size="small" severity="secondary" [label]="'common.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save" />
          <p-button size="small" [label]="'rep.plan.submit' | t" [disabled]="busy() || visitCount() === 0" (onClick)="submit()" data-testid="submit" />
        }
      </div>
    </header>
    <div class="fchips">
      @for (w of weeks(); track w.weekStart) {
        <button type="button" [attr.aria-pressed]="w.weekStart === weekStart()" (click)="open(w.weekStart)" data-testid="week">
          @if (relative(w.weekStart); as key) { {{ key | t }} · }{{ range(w.weekStart) }}
        </button>
      }
    </div>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (failed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (week(); as w) {
      @if (w.plan?.rejectReason; as why) { <div class="rp-banner bad" data-testid="why">{{ 'returns.rejectedFor' | t }}: {{ why }}</div> }
      @if (w.plan?.status === 'approved') { <div class="rp-banner ok"><app-icon name="check" />{{ 'rep.plan.banner.approved' | t }}</div> }
      @if (w.plan?.status === 'submitted') { <div class="rp-banner"><app-icon name="history" />{{ 'rep.plan.banner.submitted' | t }}</div> }

      @if (choosing()) {
        <div class="rp-create">
          <button type="button" [disabled]="busy()" (click)="suggest()" data-testid="suggest">
            <app-icon name="truck" /><strong>{{ 'rep.plan.start.auto' | t }}</strong><small>{{ 'rep.plan.start.autoHint' | t }}</small>
          </button>
          <button type="button" [disabled]="busy()" (click)="copy()" data-testid="copy">
            <app-icon name="repeat" /><strong>{{ 'rep.plan.start.copy' | t }}</strong><small>{{ 'rep.plan.start.copyHint' | t }}</small>
          </button>
          <button type="button" (click)="scratch.set(true)" data-testid="scratch">
            <app-icon name="plus" /><strong>{{ 'rep.plan.start.blank' | t }}</strong><small>{{ 'rep.plan.start.blankHint' | t }}</small>
          </button>
        </div>
      }

      @if (suggestions(); as list) {
        <section class="rp-card" data-testid="suggestions">
          <header><h2>{{ 'rep.plan.suggestions' | t }}</h2></header>
          @for (o of list; track o.code) {
            <div class="rp-item" data-testid="suggestion">
              <span><strong>{{ o.name }}</strong>
                <small><bdi dir="ltr">{{ (o.totalMetres / 1000).toFixed(1) }}</bdi> {{ 'rep.plan.km' | t }} · {{ o.outsideHours }} {{ 'rep.plan.outside' | t }}</small></span>
              <p-button size="small" [label]="'rep.plan.use' | t" (onClick)="use(o)" data-testid="use" />
            </div>
          } @empty { <p class="muted">{{ 'rep.plan.noSuggestions' | t }}</p> }
        </section>
      }

      @if (!choosing()) {
        <div class="rp-week">
          @for (d of days(); track d.day) {
            <section class="rp-day" [class.today]="d.day === todayDay" data-testid="day">
              <header>
                <strong>{{ dayName(d.day) }}</strong>
                @if (d.day === todayDay) { <p-tag severity="success" [value]="'rep.plan.today' | t" /> }
                <small>{{ d.items.length }}</small>
              </header>
              @if (editable()) {
                <select [(ngModel)]="d.dayType" (ngModelChange)="dayTypeChanged(d)" [attr.aria-label]="'rep.plan.dayType' | t" data-testid="day-type">
                  @for (t of options()?.dayTypes ?? []; track t.code) { <option [value]="t.code">{{ lang() === 'ar' ? t.nameAr : t.nameEn }}</option> }
                </select>
              } @else if (d.dayType !== 'field') { <small class="muted">{{ dayTypeName(d.dayType) }}</small> }
              @for (i of d.items; track i.key) {
                <div class="rp-visit" [class.warn]="outside(i, d.day)" data-testid="item">
                  @if (editable()) { <input type="time" dir="ltr" [(ngModel)]="i.time" (ngModelChange)="touch()" /> }
                  @else { <bdi class="time" dir="ltr">{{ i.time }}</bdi> }
                  <strong>{{ i.name }}</strong>
                  <small>{{ i.pharmacyId ? ('rep.pharmacy' | t) : i.classCode }}</small>
                  @if (outside(i, d.day)) {
                    <small>{{ 'rep.plan.outsideTag' | t }}</small>
                    @if (editable()) { <input [(ngModel)]="i.reason" (ngModelChange)="touch()" [placeholder]="'rep.plan.outsideReason' | t" data-testid="outside-reason" /> }
                    @else if (i.reason) { <small>{{ i.reason }}</small> }
                  }
                  @if (editable()) {
                    <button type="button" class="corner" [attr.aria-label]="('rep.plan.remove' | t) + ' ' + i.name" (click)="remove(d, i)" data-testid="remove"><app-icon name="x" /></button>
                  } @else if (visited().has(i.key)) { <app-icon class="corner" name="check" data-testid="visited" /> }
                </div>
              }
              @if (editable() && allowsVisits(d.dayType)) {
                <select [ngModel]="''" (ngModelChange)="add(d, $event)" data-testid="add">
                  <option value="">+ {{ 'rep.plan.addVisit' | t }}</option>
                  <optgroup [label]="'menu.myDoctors' | t">
                    @for (doc of options()?.doctors ?? []; track doc.id) { <option [value]="'d:' + doc.id">{{ doc.name }}</option> }
                  </optgroup>
                  <optgroup [label]="'rep.pharmacies' | t">
                    @for (ph of options()?.pharmacies ?? []; track ph.id) { <option [value]="'p:' + ph.id">{{ ph.name }}</option> }
                  </optgroup>
                </select>
              }
            </section>
          }
        </div>
      }
    }
  `,
})
export class RepPlan implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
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

  open(weekStart: string): void {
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
