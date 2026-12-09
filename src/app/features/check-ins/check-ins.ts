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
  templateUrl: './check-ins.html',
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
