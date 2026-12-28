import { Columns } from '../../../shared/columns/columns';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { TPipe } from '../../../core/i18n/t.pipe';
import { InventoryApi, StockMovement } from '../../../core/inventory/inventory.api';

const PAGE_SIZE = 30;

/** Every stock movement, newest first: receipts, issues for orders, counts, returns and write-offs. */
@Component({
  selector: 'app-stock-movements',
  imports: [DatePipe, Paginator, TPipe, EmptyState, ErrorState, Skeleton, Columns],
  templateUrl: './movements.html',
  styleUrl: './movements.scss',
})
export class StockMovements implements OnInit {
  private readonly api = inject(InventoryApi);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<StockMovement[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  ngOnInit(): void {
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  protected load(): void {
    this.api.movements(null, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
