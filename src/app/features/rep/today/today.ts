import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../../core/auth/auth.service';
import { Doctor, DoctorsApi } from '../../../core/doctors/doctors.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { PlanItem } from '../../../core/plans/plans.api';
import { Named, formatDay, named } from '../../../core/rep/rep-view';
import { DoctorRequest, MAX_REMINDER, PlanWeek, Reminder, RepApi, RepVisit, SampleBalance, addDays, localDay, weekOf } from '../../../core/rep/rep.api';
import { TargetLine, monthRange } from '../../../core/targets/targets.api';
import { Icon } from '../../../shared/icon/icon';

type State = 'verified' | 'flagged' | 'open' | 'next' | 'planned';
interface Row { item: PlanItem; visit: RepVisit | null; doctor: Doctor | null; state: State }

/** "My day": the day's figures, today's route with what happened to each stop, next week's plan, requests and reminders. */
@Component({
  selector: 'app-rep-today',
  imports: [DatePipe, FormsModule, RouterLink, Button, Tag, TPipe, Icon, EmptyState, ErrorState, StatusChip],
  templateUrl: './today.html',
})
export class RepToday implements OnInit {
  private readonly api = inject(RepApi);
  private readonly doctorsApi = inject(DoctorsApi);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  protected readonly day = localDay();
  protected readonly greeting = new Date().getHours() < 12 ? 'rep.today.morning' : 'rep.today.evening';
  protected readonly maxText = MAX_REMINDER;
  private readonly items = signal<PlanItem[]>([]);
  private readonly visits = signal<RepVisit[]>([]);
  private readonly weeks = signal<PlanWeek[]>([]);
  private readonly doctors = signal<Doctor[]>([]);
  private readonly specialties = signal<Named[]>([]);
  private readonly targets = signal<TargetLine[]>([]);
  protected readonly bag = signal<SampleBalance[] | null>(null);
  protected readonly requests = signal<DoctorRequest[]>([]);
  protected readonly planStatus = signal<string | null>(null);
  protected readonly open = signal<RepVisit | null>(null);
  protected readonly reminders = signal<Reminder[]>([]);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected text = '';
  protected at = '';

  protected readonly firstName = computed(() => (this.auth.session()?.name ?? '').split(/\s+/)[0] ?? '');
  protected readonly comma = computed(() => (this.i18n.lang() === 'ar' ? '،' : ','));
  protected readonly dayText = computed(() => formatDay(this.day, this.i18n.lang(), { weekday: 'long', day: 'numeric', month: 'long' }));
  protected readonly rows = computed<Row[]>(() => {
    let nextTaken = false;
    return [...this.items()].sort((a, b) => a.time.localeCompare(b.time)).map((item) => {
      const visit = this.visits().find((v) => v.planItemId === item.id) ?? null;
      let state: State;
      if (visit) state = visit.status !== 'completed' ? 'open' : visit.withinZone && !visit.mockLocation ? 'verified' : 'flagged';
      else {
        state = nextTaken ? 'planned' : 'next';
        nextTaken = true;
      }
      return { item, visit, state, doctor: this.doctors().find((d) => d.id === item.doctorId) ?? null };
    });
  });
  protected readonly done = computed(() => this.rows().filter((r) => r.visit?.status === 'completed').length);
  protected readonly next = computed(() => this.rows().find((r) => r.state === 'next') ?? null);
  /** Visits of today that are not one of the planned ones. */
  protected readonly extra = computed(() => this.visits().filter((v) => !this.items().some((i) => i.id === v.planItemId)));
  protected readonly nextWeek = computed(() => weekOf(this.weeks(), addDays(this.day, 7)));
  protected readonly units = computed(() => (this.bag() ?? []).reduce((n, b) => n + b.units, 0));
  /** This month's visit and sales targets, only the ones the server has a percentage for. */
  protected readonly targetTiles = computed(() =>
    ['visits', 'value'].map((m) => this.targets().find((l) => l.metric === m)).filter((l): l is TargetLine => !!l && l.percent !== null),
  );

  ngOnInit(): void {
    const fail = () => { this.failed.set(true); this.loaded.set(true); };
    this.api.overview().subscribe({
      next: (o) => {
        const plan = weekOf(o.weeks, this.day)?.plan ?? null;
        this.weeks.set(o.weeks);
        this.planStatus.set(plan?.status ?? null);
        this.items.set(plan?.days.find((d) => d.day === this.day)?.items ?? []);
        this.loaded.set(true);
      },
      error: fail,
    });
    this.api.visits({ from: this.day, to: this.day }).subscribe({ next: (p) => this.visits.set(p.items), error: fail });
    this.api.visits({ status: 'checked_in' }, 1).subscribe({ next: (p) => this.open.set(p.items[0] ?? null), error: fail });
    this.loadReminders();
    this.loadExtras();
  }

  protected specialty(d: Doctor | null): string {
    return named(this.specialties(), d?.specialtyId ?? null, this.i18n.lang());
  }

  protected checkIn(i: PlanItem): Record<string, string> {
    return { ...(i.doctorId ? { doctorId: i.doctorId } : { pharmacyId: i.pharmacyId! }), planItemId: i.id, name: i.name };
  }

  add(): void {
    this.api.addReminder(this.text, new Date(this.at).toISOString(), null, null).subscribe({
      next: () => { this.text = ''; this.at = ''; this.loadReminders(); },
      error: () => this.failed.set(true),
    });
  }

  finish(r: Reminder): void {
    this.api.reminderDone(r.id).subscribe({ next: () => this.loadReminders(), error: () => this.failed.set(true) });
  }

  private loadReminders(): void {
    this.api.reminders().subscribe({ next: (r) => this.reminders.set(r.filter((x) => !x.doneAt)), error: () => this.reminders.set([]) });
  }

  /** The figures around the route. A figure the server does not give (permission or module off) is simply not shown. */
  private loadExtras(): void {
    const quiet = () => undefined;
    const filters = { search: '', areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
    this.doctorsApi.list(filters, 0, 100).subscribe({ next: (p) => this.doctors.set(p.items), error: quiet });
    this.api.names('specialties').subscribe({ next: (s) => this.specialties.set(s), error: quiet });
    this.api.samples().subscribe({ next: (b) => this.bag.set(b.filter((x) => x.units > 0)), error: quiet });
    this.api.requests().subscribe({ next: (p) => this.requests.set(p.items.filter((r) => r.status !== 'resolved' && r.status !== 'declined').slice(0, 5)), error: quiet });
    if (this.auth.hasPermission('targets.view')) {
      const month = monthRange(this.day.slice(0, 7))!;
      this.api.targets(month.start, month.end).subscribe({ next: (t) => this.targets.set(t.lines), error: quiet });
    }
  }
}
