import { Columns } from '../../../shared/columns/columns';
import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Product } from '../../../core/catalog/catalog.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { Rating, RepApi, RepVisit } from '../../../core/rep/rep.api';
import { VisitFilters, VisitsApi, isFlagged } from '../../../core/visits/visits.api';

const PAGE_SIZE = 20;

/** The rep's own visits (the server scopes the list), with the product ratings of the completed ones. */
@Component({
  selector: 'app-rep-visits',
  styleUrl: './my-visits.scss',
  imports: [DatePipe, RouterLink, Paginator, TPipe, EmptyState, ErrorState, Skeleton, StatusChip, Columns],
  templateUrl: './my-visits.html',
})
export class RepVisits implements OnInit {
  private readonly api = inject(RepApi);
  private readonly router = inject(Router);
  private readonly visitsApi = inject(VisitsApi);
  private readonly i18n = inject(I18nService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly flagged = isFlagged;
  protected readonly items = signal<RepVisit[]>([]);
  protected readonly ratings = signal<Partial<Record<string, Rating[]>>>({});
  private readonly products = signal<Product[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    this.api.products().subscribe({ next: (p) => this.products.set(p.items), error: () => undefined });
    this.load();
  }

  protected openVisit(id: string): void { void this.router.navigate(['/rep/visits', id]); }

  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  protected stars(n: number): string { return '★'.repeat(n) + '☆'.repeat(5 - n); }

  protected product(id: string): string {
    const p = this.products().find((x) => x.id === id);
    return p ? (this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn) : '';
  }

  protected load(): void {
    const filters: VisitFilters = { status: '', repId: '', from: '', to: '', flaggedOnly: false };
    this.visitsApi.list(filters, this.first(), PAGE_SIZE).subscribe({
      next: (page) => {
        const items = page.items as RepVisit[];
        this.items.set(items);
        this.total.set(page.total);
        this.loaded.set(true);
        this.failed.set(false);
        // the list carries no ratings: one request per completed visit on this page
        for (const v of items.filter((x) => x.status === 'completed')) {
          this.api.ratings(v.id).subscribe({ next: (s) => this.ratings.update((all) => ({ ...all, [v.id]: s.ratings })), error: () => undefined });
        }
      },
      error: () => { this.failed.set(true); this.loaded.set(true); },
    });
  }
}
