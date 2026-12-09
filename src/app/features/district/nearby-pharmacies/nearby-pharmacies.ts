import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { DistrictApi, LinkedPharmacy } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';

const PAGE_SIZE = 20;

/** Pharmacies linked to the manager's doctors. Many are not in the pharmacy app; their sales come from the uploaded sheet (Marketing ROI). */
@Component({
  selector: 'app-nearby-pharmacies',
  imports: [FormsModule, Button, Message, Paginator, Tag, TPipe],
  templateUrl: './nearby-pharmacies.html',
  styleUrl: './nearby-pharmacies.scss',
})
export class NearbyPharmacies implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected search = '';
  protected readonly items = signal<LinkedPharmacy[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  ngOnInit(): void { this.load(); }
  find(): void { this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  load(): void {
    this.loadFailed.set(false);
    this.api.linkedPharmacies(this.search, this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  protected money(v: number | null): string { return v === null ? '–' : new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB', { maximumFractionDigits: 0 }).format(v); }
}
