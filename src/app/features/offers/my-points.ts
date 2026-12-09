import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { LedgerEntry, Offer, OffersApi, PointsSummary } from '../../core/offers/offers.api';

const PAGE_SIZE = 15;

/** The pharmacy's points balance and history, and the offers running for its area. Points are earned on delivered orders and approved supplier invoices; they expire. */
@Component({
  selector: 'app-my-points',
  imports: [DatePipe, Message, Paginator, TPipe],
  templateUrl: './my-points.html',
  styles: `
    .balance { display: flex; flex-wrap: wrap; gap: 2rem; margin-bottom: 0.5rem; }
    .balance div { display: grid; }
    .big { font-size: 1.8rem; }
    .small { font-size: 0.85rem; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.5rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; display: grid; gap: 0.3rem; }
    .entry { display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: space-between; border-bottom: 1px solid var(--p-content-border-color, #ddd); padding: 0.3rem 0; }
    .neg { color: var(--p-red-600, #dc2626); }
  `,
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
