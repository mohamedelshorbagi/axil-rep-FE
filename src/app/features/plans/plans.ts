import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { TPipe } from '../../core/i18n/t.pipe';
import { forkJoin } from 'rxjs';
import { CalendarRow, PlanSummary, PlansApi, calendarRows, threeWeeks } from '../../core/plans/plans.api';

const PAGE_SIZE = 20;

export function statusSeverity(s: string): 'info' | 'success' | 'danger' | 'secondary' {
  return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : s === 'submitted' ? 'info' : 'secondary';
}

/** Weekly plans of the manager's reps. Plans waiting for a decision come first. */
@Component({
  selector: 'app-plans',
  imports: [FormsModule, DatePipe, RouterLink, Button, Message, Paginator, Tag, TPipe],
  templateUrl: './plans.html',
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.75rem; }
    .week { margin-inline-start: auto; display: inline-flex; gap: 0.4rem; align-items: center; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.5rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .warn { color: var(--p-amber-600, #d97706); font-weight: 600; }
  `,
})
export class Plans implements OnInit {
  private readonly api = inject(PlansApi);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly tabs = ['submitted', 'approved', 'rejected', ''] as const;
  protected readonly sev = statusSeverity;
  protected readonly status = signal<string>('submitted');
  protected readonly items = signal<PlanSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected week = '';

  protected readonly view = signal<'list' | 'calendar'>('list');
  protected readonly calWeeks = signal<string[]>([]);
  protected readonly calRows = signal<CalendarRow[]>([]);
  protected readonly calLoaded = signal(false);
  protected readonly calFailed = signal(false);

  ngOnInit(): void { this.load(); }

  toggleView(): void {
    this.view.set(this.view() === 'calendar' ? 'list' : 'calendar');
    if (this.view() === 'calendar') this.loadCalendar();
  }

  /** Three weeks side by side from the chosen week (this week when none is chosen), one row per rep. */
  loadCalendar(): void {
    const weeks = threeWeeks(this.week || new Date().toISOString().slice(0, 10));
    this.calWeeks.set(weeks);
    forkJoin(weeks.map((w) => this.api.week(w))).subscribe({
      next: (pages) => { this.calRows.set(calendarRows(weeks, pages.flatMap((p) => p.items))); this.calLoaded.set(true); this.calFailed.set(false); },
      error: () => this.calFailed.set(true),
    });
  }

  setStatus(s: string): void {
    this.status.set(s);
    this.reload();
  }

  reload(): void {
    this.first.set(0);
    if (this.view() === 'calendar') this.loadCalendar();
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  private load(): void {
    this.api.list(this.status(), '', this.week, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
