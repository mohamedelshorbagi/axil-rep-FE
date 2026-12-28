import { ErrorState } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { LedgerEntry, Offer, OffersApi, PointsSummary } from '../../../core/offers/offers.api';

const PAGE_SIZE = 15;

/** The pharmacy's points balance and history, and the offers running for its area. Points are earned on delivered orders and approved supplier invoices; they expire. */
@Component({
  selector: 'app-my-points',
  imports: [DatePipe, Paginator, TPipe, ErrorState],
  templateUrl: './my-points.html',
  styleUrl: './my-points.scss',
})
export class MyPoints implements OnInit {
  private readonly api = inject(OffersApi);
  protected readonly lang = inject(I18nService).lang;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly summary = signal<PointsSummary | null>(null);
  protected readonly offers = signal<Offer[]>([]);
  protected readonly ledger = signal<LedgerEntry[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    this.api.points().subscribe({ next: (s) => this.summary.set(s), error: () => this.failed.set(true) });
    this.api.active().subscribe({ next: (o) => this.offers.set(o), error: () => this.failed.set(true) });
    this.loadLedger();
  }

  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.loadLedger(); }

  private loadLedger(): void {
    this.api.ledger(this.first(), PAGE_SIZE).subscribe({ next: (p) => { this.ledger.set(p.items); this.total.set(p.total); }, error: () => this.failed.set(true) });
  }
}
