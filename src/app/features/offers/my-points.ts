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
  template: `
    <header class="page-head"><div><h1>{{ 'points.title' | t }}</h1><p class="muted">{{ 'points.subtitle' | t }}</p></div></header>
    @if (failed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (summary(); as s) {
      <section class="balance" data-testid="balance">
        <div><span class="muted">{{ 'points.balance' | t }}</span><strong class="big ltr" data-testid="points">{{ s.balance }}</strong></div>
        <div><span class="muted">{{ 'points.worth' | t }}</span><strong class="big ltr" data-testid="worth">{{ s.balanceEgp.toFixed(2) }}</strong></div>
        @if (s.nextExpiry) { <div><span class="muted">{{ 'points.nextExpiry' | t }}</span><strong class="ltr">{{ s.nextExpiry | date: 'mediumDate' }}</strong></div> }
      </section>
      <p class="muted small" data-testid="rules">{{ 'points.rules' | t }}: {{ 'points.earn' | t }} {{ s.egpPerPoint }} · {{ 'points.value' | t }} {{ s.pointValueEgp }} · {{ 'points.expires' | t }} {{ s.expiryMonths }}</p>
    }

    <h2>{{ 'points.offers' | t }}</h2>
    @if (offers().length === 0) { <p class="muted" data-testid="no-offers">{{ 'points.noOffers' | t }}</p> }
    <ul class="list">
      @for (o of offers(); track o.id) {
        <li class="card" data-testid="offer">
          <strong>{{ lang() === 'ar' ? o.titleAr : o.titleEn }}</strong>
          @if (lang() === 'ar' ? o.bodyAr : o.bodyEn; as b) { <p>{{ b }}</p> }
          <span class="muted ltr">{{ o.startsAt | date: 'mediumDate' }} → {{ o.endsAt | date: 'mediumDate' }}</span>
        </li>
      }
    </ul>

    <h2>{{ 'points.history' | t }}</h2>
    @if (ledger().length === 0) { <p class="muted" data-testid="no-ledger">{{ 'points.noHistory' | t }}</p> }
    <ul class="list">
      @for (e of ledger(); track e.id) {
        <li class="entry" data-testid="entry">
          <span class="ltr muted">{{ e.createdAt | date: 'medium' }}</span>
          <span>{{ 'points.type.' + e.type | t }}@if (e.note) { · {{ e.note }} }</span>
          <strong class="ltr" [class.neg]="e.points < 0">{{ e.points > 0 ? '+' : '' }}{{ e.points }}</strong>
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />
  `,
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
