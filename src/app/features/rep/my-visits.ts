import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Product } from '../../core/catalog/catalog.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Rating, RepApi, RepVisit } from '../../core/rep/rep.api';
import { VisitFilters, VisitsApi, isFlagged } from '../../core/visits/visits.api';

const PAGE_SIZE = 20;

/** The rep's own visits (the server scopes the list), with the product ratings of the completed ones. */
@Component({
  selector: 'app-rep-visits',
  styles: `tr.open { cursor: pointer; }`,
  imports: [DatePipe, RouterLink, Message, Paginator, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'menu.myVisits' | t }}</h1><p class="muted">{{ 'rep.visits.subtitle' | t }}</p></div></header>
    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    <section class="rp-card">
      @if (loaded() && items().length === 0 && !failed()) { <p class="muted" data-testid="empty">{{ 'visits.empty' | t }}</p> }
      @if (items().length > 0) {
        <div class="rp-scroll">
          <table class="rp-table">
            <thead><tr>
              <th>{{ 'rep.col.date' | t }}</th><th>{{ 'rep.col.time' | t }}</th><th>{{ 'rep.col.doctor' | t }}</th><th>{{ 'rep.col.ratings' | t }}</th><th>{{ 'rep.col.status' | t }}</th>
            </tr></thead>
            <tbody>
              @for (v of items(); track v.id) {
                <tr data-testid="visit" class="open" (click)="openVisit(v.id)">
                  <td><bdi dir="ltr">{{ v.createdAt | date: 'EEE d MMM' }}</bdi></td>
                  <td><bdi dir="ltr">{{ v.createdAt | date: 'HH:mm' }}</bdi></td>
                  <td><a class="name" [routerLink]="['/rep/visits', v.id]">{{ v.doctorName ?? v.pharmacyName }}</a></td>
                  <td>
                    @for (r of ratings()[v.id] ?? []; track r.productId) {
                      <span class="rp-product" data-testid="rating">{{ product(r.productId) }}
                        <bdi class="rp-stars" dir="ltr" [attr.aria-label]="r.rating + ' / 5'">{{ stars(r.rating) }}</bdi>
                      </span>
                    }
                  </td>
                  <td>
                    @if (v.status !== 'completed') { <p-tag severity="info" [value]="'rep.state.open' | t" /> }
                    @else if (flagged(v)) { <p-tag severity="warn" [value]="'rep.visits.flagged' | t" /> }
                    @else { <p-tag severity="success" [value]="'rep.visits.verified' | t" /> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
    @if (total() > pageSize) { <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" /> }
  `,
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

  private load(): void {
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
