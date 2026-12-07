import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { CheckIn, CheckInFilters, CheckInsApi, Delivery, RepOption, addReps } from '../../core/check-ins/check-ins.api';
import { TPipe } from '../../core/i18n/t.pipe';

const PAGE_SIZE = 20;

/** Delivery check-ins, with the far-away and mock-location ones highlighted. */
@Component({
  selector: 'app-check-ins',
  imports: [FormsModule, DatePipe, DecimalPipe, Message, Paginator, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'checkIns.title' | t }}</h1><p class="muted">{{ 'checkIns.subtitle' | t }}</p></div></header>
    <div class="bar">
      <select [(ngModel)]="filters.repId" (ngModelChange)="reload()" data-testid="rep">
        <option value="">{{ 'checkIns.anyRep' | t }}</option>@for (r of reps(); track r.id) { <option [value]="r.id">{{ r.fullName }}</option> }
      </select>
      <label><span class="muted">{{ 'checkIns.from' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="filters.from" (ngModelChange)="reload()" /></label>
      <label><span class="muted">{{ 'checkIns.to' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="filters.to" (ngModelChange)="reload()" /></label>
      <label class="check"><input type="checkbox" [(ngModel)]="filters.flaggedOnly" (ngModelChange)="reload()" data-testid="flagged-only" /> {{ 'checkIns.flaggedOnly' | t }}</label>
    </div>
    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !failed()) { <p class="muted" data-testid="empty">{{ 'checkIns.empty' | t }}</p> }
    @if (items().length > 0) {
      <div class="scroll">
        <table class="tbl">
          <thead><tr><th>{{ 'checkIns.time' | t }}</th><th>{{ 'checkIns.rep' | t }}</th><th>{{ 'checkIns.pharmacy' | t }}</th><th>{{ 'checkIns.order' | t }}</th><th>{{ 'checkIns.checkIns' | t }}</th></tr></thead>
          <tbody>
            @for (d of items(); track d.id) {
              <tr data-testid="delivery" [class.flagged]="d.flagged">
                <td><bdi dir="ltr">{{ d.assignedAt | date: 'short' }}</bdi></td>
                <td>{{ d.repName }}</td>
                <td>{{ d.pharmacyName }}</td>
                <td><bdi dir="ltr">#{{ d.orderNo }}</bdi></td>
                <td>
                  @if (details()[d.id]; as list) {
                    @for (c of list; track c.id) {
                      <div data-testid="check-in">
                        <bdi dir="ltr">{{ c.createdAt | date: 'short' }}</bdi> · {{ c.distanceM | number: '1.0-0' }} {{ 'checkIns.meters' | t }}
                        @if (!c.withinZone) { <p-tag severity="warn" [value]="'checkIns.far' | t" data-testid="far" /> }
                        @if (c.mockLocation) { <p-tag severity="danger" [value]="'checkIns.mock' | t" data-testid="mock" /> }
                        @if (c.reason) { <span class="muted">{{ c.reason }}</span> }
                      </div>
                    }
                  } @else if (d.checkInCount > 0) {
                    <button type="button" class="link" (click)="open(d)" data-testid="show">{{ 'checkIns.show' | t }} ({{ d.checkInCount }})</button>
                  } @else { <span class="muted">{{ 'checkIns.none' | t }}</span> }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" />
    }
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; margin-block-end: 0.75rem; }
    .check { display: inline-flex; gap: 0.35rem; align-items: center; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.5rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .link { background: none; border: 0; padding: 0; cursor: pointer; color: var(--p-primary-color, #2563eb); }
    .flagged { background: color-mix(in srgb, var(--p-amber-500, #f59e0b) 14%, transparent); }
  `,
})
export class CheckIns implements OnInit {
  private readonly api = inject(CheckInsApi);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<Delivery[]>([]);
  protected readonly details = signal<Record<string, CheckIn[]>>({});
  protected readonly reps = signal<RepOption[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  filters: CheckInFilters = { repId: '', from: '', to: '', flaggedOnly: false };
  private request = 0;

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  open(d: Delivery): void {
    this.api.detail(d.id).subscribe({
      next: (r) => this.details.update((all) => ({ ...all, [d.id]: r.checkIns })),
      error: () => this.failed.set(true),
    });
  }

  private load(): void {
    const mine = ++this.request;
    this.api.list(this.filters, this.first(), PAGE_SIZE).subscribe({
      next: (r) => {
        if (mine !== this.request) return;
        this.items.set(r.items); this.details.set({}); this.total.set(r.total); this.loaded.set(true); this.failed.set(false);
        this.reps.update((known) => addReps(known, r.items));
        // flagged deliveries show why without a click
        r.items.filter((d) => d.flagged).forEach((d) => this.open(d));
      },
      error: () => this.failed.set(true),
    });
  }
}
