import { Icon } from '../../../shared/icon/icon';
import { Columns } from '../../../shared/columns/columns';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../../core/auth/auth.service';
import { DistrictApi, LinkedPharmacy, PharmacyArea, validatePharmacy } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';

const PAGE_SIZE = 20;

/** Pharmacies linked to the manager's doctors. Many are not in the pharmacy app; their sales come from the uploaded sheet (Marketing ROI). */
@Component({
  selector: 'app-nearby-pharmacies',
  imports: [FormsModule, Button, Dialog, Message, Paginator, Tag, TPipe, EmptyState, ErrorState, Skeleton, Columns, Icon],
  templateUrl: './nearby-pharmacies.html',
  styleUrl: './nearby-pharmacies.scss',
})
export class NearbyPharmacies implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  protected readonly canAdd = this.auth.hasPermission('pharmacies.manage');
  protected readonly lang = this.i18n.lang;
  protected readonly pageSize = PAGE_SIZE;
  protected search = '';
  protected readonly items = signal<LinkedPharmacy[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly adding = signal(false);
  protected readonly areas = signal<PharmacyArea[]>([]);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected form = { name: '', areaId: '', address: '', phone: '' };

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

  openAdd(): void {
    this.form = { name: '', areaId: '', address: '', phone: '' };
    this.formError.set(null);
    this.adding.set(true);
    if (this.areas().length === 0) this.api.pharmacyAreas().subscribe({ next: (a) => this.areas.set(a), error: () => this.formError.set('orders.err.failed') });
  }

  /** Adds the pharmacy. It gets its system code at once, even if it never registers in the pharmacy app. */
  add(): void {
    const bad = validatePharmacy(this.form);
    if (bad) { this.formError.set(bad); return; }
    this.busy.set(true); this.formError.set(null);
    this.api.addPharmacy({ name: this.form.name.trim(), areaId: this.form.areaId, address: this.form.address.trim(), phone: this.form.phone.trim() || null }).subscribe({
      next: (p) => { this.busy.set(false); this.adding.set(false); this.notice.set(this.i18n.t('district.pharm.added').replace('{code}', p.systemCode)); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set((e.error as { error?: string } | null)?.error ?? 'orders.err.failed'); },
    });
  }

  /** Header of the sales column: the name of last month. */
  protected salesHeader(): string {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
    return this.i18n.t('district.pharm.salesOf').replace('{month}', new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long' }).format(d));
  }

  protected errText(e: string): string { return e.includes('.') && !e.includes(' ') ? this.i18n.t(e) : e; }
  protected money(v: number | null): string { return v === null ? '–' : new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { maximumFractionDigits: 0 }).format(v); }
}
