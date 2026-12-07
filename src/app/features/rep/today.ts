import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../core/auth/auth.service';
import { Doctor, DoctorsApi } from '../../core/doctors/doctors.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { PlanItem } from '../../core/plans/plans.api';
import { Named, formatDay, named } from '../../core/rep/rep-view';
import { DoctorRequest, MAX_REMINDER, PlanWeek, Reminder, RepApi, RepVisit, SampleBalance, addDays, localDay, weekOf } from '../../core/rep/rep.api';
import { TargetLine, monthRange } from '../../core/targets/targets.api';
import { Icon } from '../../shared/icon';

type State = 'verified' | 'flagged' | 'open' | 'next' | 'planned';
interface Row { item: PlanItem; visit: RepVisit | null; doctor: Doctor | null; state: State }

/** "My day": the day's figures, today's route with what happened to each stop, next week's plan, requests and reminders. */
@Component({
  selector: 'app-rep-today',
  imports: [DatePipe, FormsModule, RouterLink, Button, Message, Tag, TPipe, Icon],
  template: `
    <header class="page-head">
      <div>
        <h1 data-testid="greeting">{{ greeting | t }}@if (firstName()) {{{ comma() }} <bdi>{{ firstName() }}</bdi>}. {{ done() }} {{ 'rep.today.of' | t }} {{ rows().length }} {{ 'rep.today.done' | t }}</h1>
        <p class="muted">{{ dayText() }}</p>
      </div>
      <div class="head-actions"><a class="rp-link-btn" routerLink="/rep/doctors" data-testid="unplanned">{{ 'rep.today.unplanned' | t }}</a></div>
    </header>

    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (open(); as v) {
      <div class="rp-banner warn" data-testid="open-visit">
        <strong>{{ 'rep.today.open' | t }}</strong><span>{{ v.doctorName ?? v.pharmacyName }}</span>
        <span class="rp-end"></span><a class="rp-link-btn" [routerLink]="['/rep/visits', v.id]" data-testid="resume">{{ 'rep.today.resume' | t }}</a>
      </div>
    }

    <div class="rp-tiles">
      <div class="rp-tile" data-testid="tile-visits">
        <span>{{ 'rep.today.tile.visits' | t }}</span><b><bdi dir="ltr">{{ done() }}</bdi> <i>/ {{ rows().length }}</i></b>
        @if (next(); as n) { <small>{{ 'rep.today.tile.next' | t }} <bdi dir="ltr">{{ n.item.time }}</bdi> · {{ n.item.name }}</small> }
      </div>
      @for (l of targetTiles(); track l.metric) {
        <div class="rp-tile" data-testid="tile-target">
          <span>{{ (l.metric === 'value' ? 'rep.today.tile.sales' : 'rep.today.tile.monthVisits') | t }}</span>
          <b><bdi dir="ltr">{{ l.percent!.toFixed(0) }}%</bdi></b>
          <small><bdi dir="ltr">{{ l.achieved.toLocaleString('en') }} / {{ l.amount.toLocaleString('en') }}</bdi></small>
        </div>
      }
      @if (bag(); as b) {
        <div class="rp-tile" data-testid="tile-samples">
          <span>{{ 'rep.today.tile.samples' | t }}</span><b><bdi dir="ltr">{{ units() }}</bdi></b>
          <small>{{ b.length }} {{ 'rep.today.tile.products' | t }}</small>
        </div>
      }
    </div>

    <div class="rp-cols">
      <div>
        <section class="rp-card">
          <header><h2>{{ 'rep.today.route' | t }}</h2>
            @if (planStatus(); as s) { <p-tag [value]="'plans.status.' + s | t" [severity]="s === 'approved' ? 'success' : 'warn'" data-testid="plan-status" /> }
          </header>
          @if (loaded() && rows().length === 0) {
            <p class="muted" data-testid="empty">{{ 'rep.today.nothing' | t }} <a routerLink="/rep/plan">{{ 'rep.today.openPlan' | t }}</a></p>
          }
          @if (rows().length > 0) {
            <div class="rp-scroll">
              <table class="rp-table">
                <thead><tr>
                  <th>{{ 'rep.col.time' | t }}</th><th>{{ 'rep.col.doctor' | t }}</th><th>{{ 'rep.col.specialty' | t }}</th><th>{{ 'rep.col.window' | t }}</th><th>{{ 'rep.col.status' | t }}</th>
                </tr></thead>
                <tbody>
                  @for (r of rows(); track r.item.id) {
                    <tr data-testid="planned">
                      <td><bdi dir="ltr">{{ r.item.time }}</bdi></td>
                      <td>
                        @if (r.item.doctorId) { <a class="name" [routerLink]="['/rep/doctors', r.item.doctorId]">{{ r.item.name }}</a> } @else { <strong>{{ r.item.name }}</strong> }
                      </td>
                      <td>{{ r.item.pharmacyId ? ('rep.pharmacy' | t) : specialty(r.doctor) }}</td>
                      <td>@if (r.doctor?.visitFrom) { <bdi dir="ltr">{{ r.doctor!.visitFrom }}–{{ r.doctor!.visitTo }}</bdi> }</td>
                      <td>
                        @if (r.visit; as v) {
                          <a [routerLink]="['/rep/visits', v.id]" data-testid="visited">
                            <p-tag [severity]="r.state === 'verified' ? 'success' : 'warn'" [value]="'rep.state.' + r.state | t" />
                          </a>
                        } @else {
                          <span class="rp-row">
                            @if (r.state === 'next') { <p-tag severity="info" [value]="'rep.state.next' | t" /> } @else { <span class="muted">{{ 'rep.state.planned' | t }}</span> }
                            <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="checkIn(r.item)" data-testid="check-in">{{ 'rep.checkIn' | t }}</a>
                          </span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        @if (extra().length > 0) {
          <section class="rp-card">
            <header><h2>{{ 'rep.today.extra' | t }}</h2></header>
            @for (v of extra(); track v.id) {
              <a class="rp-item" [routerLink]="['/rep/visits', v.id]" data-testid="extra">
                <bdi dir="ltr">{{ v.createdAt | date: 'shortTime' }}</bdi><span><strong>{{ v.doctorName ?? v.pharmacyName }}</strong></span>
                <small>{{ 'visits.status.' + v.status | t }}</small>
              </a>
            }
          </section>
        }
      </div>

      <div>
        @if (nextWeek(); as w) {
          <section class="rp-card" data-testid="next-week">
            <header><h2>{{ 'rep.today.weekPlan' | t }}</h2>
              <p-tag [severity]="w.plan?.status === 'approved' ? 'success' : w.plan?.status === 'rejected' ? 'danger' : 'secondary'" [value]="(w.plan ? 'plans.status.' + w.plan.status : 'rep.plan.none') | t" />
            </header>
            <p><a class="rp-link-btn" routerLink="/rep/plan" [queryParams]="{ week: w.weekStart }">{{ (w.plan ? 'rep.today.openPlan' : 'rep.today.createPlan') | t }}</a></p>
          </section>
        }

        <section class="rp-card">
          <header><h2>{{ 'rep.today.requests' | t }}</h2></header>
          @for (r of requests(); track r.id) {
            <a class="rp-item" [routerLink]="['/rep/doctors', r.doctorId]" data-testid="open-request">
              <app-icon name="message" /><span><strong>{{ r.doctorName }}</strong><small>{{ r.details || ('rep.kind.' + r.kind | t) }}</small></span><app-icon name="right" class="flip" />
            </a>
          } @empty { <p class="muted">{{ 'rep.today.noRequests' | t }}</p> }
        </section>

        <section class="rp-card">
          <header><h2>{{ 'rep.reminders.title' | t }}</h2></header>
          @for (r of reminders(); track r.id) {
            <div class="rp-item" data-testid="reminder">
              <span><strong>{{ r.text }}</strong><small><bdi dir="ltr">{{ r.remindAt | date: 'short' }}</bdi></small></span>
              <p-button size="small" severity="secondary" [label]="'rep.reminders.done' | t" (onClick)="finish(r)" data-testid="done" />
            </div>
          } @empty { <p class="muted">{{ 'rep.reminders.none' | t }}</p> }
          <p class="rp-row">
            <input [(ngModel)]="text" [maxlength]="maxText" [placeholder]="'rep.reminders.text' | t" data-testid="reminder-text" />
            <input type="datetime-local" dir="ltr" [(ngModel)]="at" data-testid="reminder-at" />
            <p-button size="small" [label]="'rep.reminders.add' | t" [disabled]="!text.trim() || !at" (onClick)="add()" data-testid="reminder-add" />
          </p>
        </section>
      </div>
    </div>
  `,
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
