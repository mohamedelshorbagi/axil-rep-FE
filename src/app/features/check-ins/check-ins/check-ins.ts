import { Columns } from '../../../shared/columns/columns';
import { SavedFilters } from '../../../shared/saved-filters/saved-filters';
import { FilterField } from '../../../shared/saved-filters/saved-filters';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { CheckIn, CheckInFilters, CheckInsApi, Delivery, RepOption, addReps } from '../../../core/check-ins/check-ins.api';
import { TPipe } from '../../../core/i18n/t.pipe';

const PAGE_SIZE = 20;

/** Delivery check-ins, with the far-away and mock-location ones highlighted. */
@Component({
  selector: 'app-check-ins',
  imports: [FormsModule, DatePipe, DecimalPipe, Paginator, Tag, TPipe, EmptyState, ErrorState, Skeleton, SavedFilters, Columns],
  templateUrl: './check-ins.html',
  styleUrl: './check-ins.scss',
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

  protected readonly savedFields: FilterField[] = [
    { key: 'repId', label: 'checkIns.anyRep', text: (v: unknown) => this.reps().find((r) => r.id === v)?.fullName },
    { key: 'from', label: 'checkIns.from' },
    { key: 'to', label: 'checkIns.to' },
    { key: 'flaggedOnly', label: 'checkIns.flaggedOnly' },
  ];
}
