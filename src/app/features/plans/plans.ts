import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { TPipe } from '../../core/i18n/t.pipe';
import { PlanSummary, PlansApi } from '../../core/plans/plans.api';

const PAGE_SIZE = 20;

export function statusSeverity(s: string): 'info' | 'success' | 'danger' | 'secondary' {
  return s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : s === 'submitted' ? 'info' : 'secondary';
}

/** Weekly plans of the manager's reps. Plans waiting for a decision come first. */
@Component({
  selector: 'app-plans',
  imports: [FormsModule, DatePipe, RouterLink, Button, Message, Paginator, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'plans.title' | t }}</h1><p class="muted">{{ 'plans.subtitle' | t }}</p></div></header>

    <div class="tabs" role="tablist">
      @for (s of tabs; track s) {
        <p-button [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" size="small" [label]="(s ? 'plans.status.' + s : 'plans.all') | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + (s || 'all')" />
      }
      <label class="week"><span class="muted">{{ 'plans.week' | t }}</span> <input type="date" [(ngModel)]="week" (ngModelChange)="reload()" class="ltr" data-testid="week" /></label>
    </div>

    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'plans.empty' | t }}</p> }

    @if (items().length > 0) {
      <div class="scroll">
        <table class="tbl">
          <thead><tr><th>{{ 'plans.rep' | t }}</th><th>{{ 'plans.week' | t }}</th><th>{{ 'plans.statusCol' | t }}</th><th class="r">{{ 'plans.visits' | t }}</th><th class="r">{{ 'plans.outside' | t }}</th><th>{{ 'plans.sentAt' | t }}</th><th></th></tr></thead>
          <tbody>
            @for (p of items(); track p.id) {
              <tr data-testid="plan">
                <td data-testid="rep">{{ p.repName }}</td>
                <td class="ltr">{{ p.weekStart }}</td>
                <td><p-tag [severity]="sev(p.status)" [value]="'plans.status.' + p.status | t" data-testid="status" /></td>
                <td class="r">{{ p.visits }}</td>
                <td class="r" [class.warn]="p.outsideHours > 0">{{ p.outsideHours }}</td>
                <td class="ltr">{{ p.submittedAt ? (p.submittedAt | date: 'short') : '' }}</td>
                <td><a [routerLink]="['/plans', p.id]" data-testid="open">{{ (p.status === 'submitted' ? 'plans.review' : 'orders.details') | t }}</a></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />
  `,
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

  ngOnInit(): void { this.load(); }

  setStatus(s: string): void {
    this.status.set(s);
    this.reload();
  }

  reload(): void {
    this.first.set(0);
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
