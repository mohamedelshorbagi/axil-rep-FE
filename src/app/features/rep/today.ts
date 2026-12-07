import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { TPipe } from '../../core/i18n/t.pipe';
import { PlanItem } from '../../core/plans/plans.api';
import { MAX_REMINDER, Reminder, RepApi, RepVisit, localDay, weekOf } from '../../core/rep/rep.api';

interface Row { item: PlanItem; visit: RepVisit | null }

/** The rep's day: the planned visits of today with what happened to each, a visit still open, and reminders. */
@Component({
  selector: 'app-rep-today',
  imports: [DatePipe, FormsModule, RouterLink, Button, Message, Tag, TPipe],
  template: `
    <header class="page-head">
      <div><h1>{{ 'rep.today.title' | t }}</h1><p class="muted"><bdi dir="ltr">{{ day }}</bdi></p></div>
      <div class="head-actions"><a class="rp-link-btn" routerLink="/rep/doctors" data-testid="unplanned">{{ 'rep.today.unplanned' | t }}</a></div>
    </header>

    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (open(); as v) {
      <section class="rp-panel rp-warn" data-testid="open-visit">
        <div class="rp-row"><strong>{{ 'rep.today.open' | t }}</strong><span>{{ v.doctorName ?? v.pharmacyName }}</span>
          <span class="rp-end"></span><a class="rp-link-btn" [routerLink]="['/rep/visits', v.id]" data-testid="resume">{{ 'rep.today.resume' | t }}</a></div>
      </section>
    }

    <section class="rp-panel">
      <div class="rp-row"><h2>{{ 'rep.today.planned' | t }}</h2><span class="rp-end"></span>
        @if (planStatus(); as s) { <p-tag [value]="'plans.status.' + s | t" [severity]="s === 'approved' ? 'success' : 'warn'" data-testid="plan-status" /> }
      </div>
      @if (loaded() && rows().length === 0) {
        <p class="muted" data-testid="empty">{{ 'rep.today.nothing' | t }} <a routerLink="/rep/plan">{{ 'rep.today.openPlan' | t }}</a></p>
      }
      @for (r of rows(); track r.item.id) {
        <div class="rp-line" data-testid="planned">
          <bdi dir="ltr">{{ r.item.time }}</bdi>
          <strong>{{ r.item.name }}</strong>
          @if (r.item.classCode) { <p-tag severity="secondary" [value]="r.item.classCode" /> }
          @if (r.item.pharmacyId) { <p-tag severity="info" [value]="'rep.pharmacy' | t" /> }
          <span class="rp-end"></span>
          @if (r.visit; as v) {
            <a [routerLink]="['/rep/visits', v.id]" data-testid="visited">{{ 'visits.status.' + v.status | t }}</a>
          } @else {
            <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="checkIn(r.item)" data-testid="check-in">{{ 'rep.checkIn' | t }}</a>
          }
        </div>
      }
    </section>

    @if (extra().length > 0) {
      <section class="rp-panel">
        <h2>{{ 'rep.today.extra' | t }}</h2>
        @for (v of extra(); track v.id) {
          <div class="rp-line" data-testid="extra">
            <bdi dir="ltr">{{ v.createdAt | date: 'shortTime' }}</bdi><strong>{{ v.doctorName ?? v.pharmacyName }}</strong><span class="rp-end"></span>
            <a [routerLink]="['/rep/visits', v.id]">{{ 'visits.status.' + v.status | t }}</a>
          </div>
        }
      </section>
    }

    <section class="rp-panel">
      <h2>{{ 'rep.reminders.title' | t }}</h2>
      @for (r of reminders(); track r.id) {
        <div class="rp-line" data-testid="reminder">
          <bdi dir="ltr">{{ r.remindAt | date: 'short' }}</bdi><span>{{ r.text }}</span><span class="rp-end"></span>
          <p-button size="small" severity="secondary" [label]="'rep.reminders.done' | t" (onClick)="done(r)" data-testid="done" />
        </div>
      } @empty { <p class="muted">{{ 'rep.reminders.none' | t }}</p> }
      <div class="rp-row">
        <input [(ngModel)]="text" [maxlength]="maxText" [placeholder]="'rep.reminders.text' | t" data-testid="reminder-text" />
        <input type="datetime-local" dir="ltr" [(ngModel)]="at" data-testid="reminder-at" />
        <p-button size="small" [label]="'rep.reminders.add' | t" [disabled]="!text.trim() || !at" (onClick)="add()" data-testid="reminder-add" />
      </div>
    </section>
  `,
})
export class RepToday implements OnInit {
  private readonly api = inject(RepApi);
  protected readonly day = localDay();
  protected readonly maxText = MAX_REMINDER;
  private readonly items = signal<PlanItem[]>([]);
  private readonly visits = signal<RepVisit[]>([]);
  protected readonly planStatus = signal<string | null>(null);
  protected readonly open = signal<RepVisit | null>(null);
  protected readonly reminders = signal<Reminder[]>([]);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected text = '';
  protected at = '';

  protected readonly rows = computed<Row[]>(() =>
    [...this.items()].sort((a, b) => a.time.localeCompare(b.time)).map((item) => ({ item, visit: this.visits().find((v) => v.planItemId === item.id) ?? null })),
  );
  /** Visits of today that are not one of the planned ones. */
  protected readonly extra = computed(() => this.visits().filter((v) => !this.items().some((i) => i.id === v.planItemId)));

  ngOnInit(): void {
    const fail = () => { this.failed.set(true); this.loaded.set(true); };
    this.api.overview().subscribe({
      next: (o) => {
        const plan = weekOf(o.weeks, this.day)?.plan ?? null;
        this.planStatus.set(plan?.status ?? null);
        this.items.set(plan?.days.find((d) => d.day === this.day)?.items ?? []);
        this.loaded.set(true);
      },
      error: fail,
    });
    this.api.visits({ from: this.day, to: this.day }).subscribe({ next: (p) => this.visits.set(p.items), error: fail });
    this.api.visits({ status: 'checked_in' }, 1).subscribe({ next: (p) => this.open.set(p.items[0] ?? null), error: fail });
    this.loadReminders();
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

  done(r: Reminder): void {
    this.api.reminderDone(r.id).subscribe({ next: () => this.loadReminders(), error: () => this.failed.set(true) });
  }

  private loadReminders(): void {
    this.api.reminders().subscribe({ next: (r) => this.reminders.set(r.filter((x) => !x.doneAt)), error: () => this.reminders.set([]) });
  }
}
