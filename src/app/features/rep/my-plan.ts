import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable, concatMap } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { DraftDay, DraftItem, PlanContent, PlanOptions, isOutside, toContent, toDraft, validateDraft } from '../../core/plans/plans.api';
import { PlanOption, PlanWeek, RepApi, addDays, serverMessage } from '../../core/rep/rep.api';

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
  imports: [FormsModule, Button, Message, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'rep.plan.title' | t }}</h1><p class="muted">{{ 'rep.plan.subtitle' | t }}</p></div></header>
    <div class="fchips">
      @for (w of weeks(); track w.weekStart) {
        <button type="button" [attr.aria-pressed]="w.weekStart === weekStart()" (click)="open(w.weekStart)" data-testid="week">
          <bdi dir="ltr">{{ w.weekStart }}</bdi> · {{ (w.plan ? 'plans.status.' + w.plan.status : 'rep.plan.none') | t }}
        </button>
      }
    </div>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (failed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (week(); as w) {
      <section class="rp-panel">
        <div class="rp-row">
          @if (w.plan; as p) {
            <p-tag [value]="'plans.status.' + p.status | t" [severity]="p.status === 'approved' ? 'success' : p.status === 'rejected' ? 'danger' : 'info'" data-testid="status" />
          }
          <span data-testid="count">{{ visitCount() }} {{ 'plans.visitsShort' | t }}</span>
          <span class="rp-end"></span>
          @if (editable()) {
            <p-button size="small" severity="secondary" [label]="'rep.plan.copy' | t" [disabled]="busy()" (onClick)="copy()" data-testid="copy" />
            <select [(ngModel)]="perDay" [attr.aria-label]="'rep.plan.perDay' | t">@for (n of [4, 6, 8, 10]; track n) { <option [ngValue]="n">{{ n }}</option> }</select>
            <p-button size="small" severity="secondary" [label]="'rep.plan.suggest' | t" [disabled]="busy()" (onClick)="suggest()" data-testid="suggest" />
            <p-button size="small" severity="secondary" [label]="'common.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save" />
            <p-button size="small" [label]="'rep.plan.submit' | t" [disabled]="busy() || visitCount() === 0" (onClick)="submit()" data-testid="submit" />
          }
        </div>
        @if (w.plan?.rejectReason; as why) { <p data-testid="why">{{ 'returns.rejectedFor' | t }}: {{ why }}</p> }
      </section>

      @if (suggestions(); as list) {
        <section class="rp-panel" data-testid="suggestions">
          <h2>{{ 'rep.plan.suggestions' | t }}</h2>
          @for (o of list; track o.code) {
            <div class="rp-line" data-testid="suggestion">
              <strong>{{ o.name }}</strong>
              <span><bdi dir="ltr">{{ (o.totalMetres / 1000).toFixed(1) }}</bdi> {{ 'rep.plan.km' | t }}</span>
              <span class="muted">{{ o.outsideHours }} {{ 'rep.plan.outside' | t }}</span>
              <span class="rp-end"></span>
              <p-button size="small" [label]="'rep.plan.use' | t" (onClick)="use(o)" data-testid="use" />
            </div>
          } @empty { <p class="muted">{{ 'rep.plan.noSuggestions' | t }}</p> }
        </section>
      }

      @for (d of days(); track d.day) {
        <section class="rp-panel" data-testid="day">
          <div class="rp-row">
            <h2><bdi dir="ltr">{{ d.day }}</bdi> · {{ 'rep.weekday.' + weekday(d.day) | t }}</h2>
            <span class="rp-end"></span>
            <select [(ngModel)]="d.dayType" (ngModelChange)="dayTypeChanged(d)" [disabled]="!editable()" [attr.aria-label]="'rep.plan.dayType' | t" data-testid="day-type">
              @for (t of options()?.dayTypes ?? []; track t.code) { <option [value]="t.code">{{ lang() === 'ar' ? t.nameAr : t.nameEn }}</option> }
            </select>
          </div>
          @for (i of d.items; track i.key) {
            <div class="rp-line" data-testid="item">
              <input type="time" dir="ltr" [(ngModel)]="i.time" [disabled]="!editable()" (ngModelChange)="touch()" />
              <strong>{{ i.name }}</strong>
              @if (i.classCode) { <p-tag severity="secondary" [value]="i.classCode" /> }
              @if (outside(i, d.day)) {
                <p-tag severity="warn" [value]="'rep.plan.outsideTag' | t" />
                <input [(ngModel)]="i.reason" [disabled]="!editable()" (ngModelChange)="touch()" [placeholder]="'rep.plan.outsideReason' | t" data-testid="outside-reason" />
              }
              <span class="rp-end"></span>
              @if (editable()) { <p-button size="small" [text]="true" severity="danger" [label]="'rep.plan.remove' | t" (onClick)="remove(d, i)" data-testid="remove" /> }
            </div>
          }
          @if (editable() && allowsVisits(d.dayType)) {
            <div class="rp-row">
              <select [ngModel]="''" (ngModelChange)="add(d, $event)" data-testid="add">
                <option value="">{{ 'rep.plan.addVisit' | t }}</option>
                <optgroup [label]="'menu.myDoctors' | t">
                  @for (doc of options()?.doctors ?? []; track doc.id) { <option [value]="'d:' + doc.id">{{ doc.name }}</option> }
                </optgroup>
                <optgroup [label]="'rep.pharmacies' | t">
                  @for (ph of options()?.pharmacies ?? []; track ph.id) { <option [value]="'p:' + ph.id">{{ ph.name }}</option> }
                </optgroup>
              </select>
            </div>
          }
        </section>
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
  protected perDay = 6;
  private nextKey = 0;

  ngOnInit(): void {
    this.api.planOptions().subscribe({ next: (o) => this.options.set(o), error: () => this.failed.set(true) });
    this.load();
  }

  protected weekday(day: string): number { return new Date(`${day}T00:00:00Z`).getUTCDay(); }
  protected allowsVisits(code: string): boolean { return this.options()?.dayTypes.find((t) => t.code === code)?.allowsVisits ?? code === 'field'; }
  protected outside(i: DraftItem, day: string): boolean { return isOutside(this.options()?.doctors.find((d) => d.id === i.doctorId), day, i.time); }
  protected touch(): void { this.days.update((d) => [...d]); }

  open(weekStart: string): void {
    this.weekStart.set(weekStart);
    this.suggestions.set(null);
    this.notice.set(null);
    const w = this.week();
    this.days.set(w ? draftWeek(w) : []);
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
        const keep = o.weeks.some((w) => w.weekStart === this.weekStart()) ? this.weekStart() : (o.weeks[0]?.weekStart ?? '');
        this.open(keep);
        after?.();
      },
      error: () => this.failed.set(true),
    });
  }
}
