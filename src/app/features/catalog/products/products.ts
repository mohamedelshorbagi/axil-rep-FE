import { Icon } from '../../../shared/icon/icon';
import { Columns } from '../../../shared/columns/columns';
import { SavedFilters } from '../../../shared/saved-filters/saved-filters';
import { FilterField } from '../../../shared/saved-filters/saved-filters';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { MasterItem } from '../../../core/admin/admin.api';
import { AdminApi } from '../../../core/admin/admin.api';
import { AuthService } from '../../../core/auth/auth.service';
import { AvailabilityOverride, CatalogApi, Product, ProductInput } from '../../../core/catalog/catalog.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from '../../admin/user-form';

const PAGE_SIZE = 20;
const MAX_PRICE = 9_999_999_999.99;

/** Translation keys of the errors in a product form; an empty object means it can be sent. Mirrors the server rules. */
export function validateProduct(f: ProductInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const money = (v: number | null) => v !== null && v !== undefined && v >= 0 && v <= MAX_PRICE && Math.round(v * 100) / 100 === v;
  if (!f.code.trim()) errors['code'] = 'products.err.codeRequired';
  else if (f.code.trim().length > 40) errors['code'] = 'products.err.codeLong';
  if (!f.lineId) errors['lineId'] = 'products.err.lineRequired';
  if (!f.nameEn.trim()) errors['nameEn'] = 'products.err.nameRequired';
  if (!f.nameAr.trim()) errors['nameAr'] = 'products.err.nameRequired';
  if (!money(f.pharmacyPrice)) errors['pharmacyPrice'] = 'products.err.price';
  if (!money(f.publicPrice)) errors['publicPrice'] = 'products.err.price';
  const d = f.productDiscountPct;
  if (d === null || d === undefined || d < 0 || d > 100 || Math.round(d * 100) / 100 !== d) errors['productDiscountPct'] = 'products.err.discount';
  if ((f.dose?.length ?? 0) > 100 || (f.pack?.length ?? 0) > 100) errors['dose'] = 'products.err.short';
  const texts = [f.descriptionEn, f.descriptionAr, f.useEn, f.useAr, f.howToEn, f.howToAr, f.storageEn, f.storageAr];
  if (texts.some((t) => (t?.length ?? 0) > 4000)) errors['texts'] = 'products.err.long';
  return errors;
}

/** W-24: the product list and the edit dialog (English and Arabic fields), plus the availability switch. */
@Component({
  selector: 'app-products',
  imports: [FormsModule, Button, Checkbox, Dialog, InputNumber, InputText, Message, Paginator, Select, Tag, Textarea, TPipe, SavedFilters, Columns, Icon],
  templateUrl: './products.html',
  styleUrls: ['../../admin/admin.scss', './products.scss'],
})
export class Products implements OnInit {
  private readonly api = inject(CatalogApi);
  private readonly admin = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  protected readonly canManage = this.auth.hasPermission('catalog.manage');
  protected readonly canAvailability = this.auth.hasPermission('catalog.availability');
  protected readonly pageSize = PAGE_SIZE;
  protected readonly textFields = [
    { key: 'description', en: 'descriptionEn', ar: 'descriptionAr' },
    { key: 'use', en: 'useEn', ar: 'useAr' },
    { key: 'howTo', en: 'howToEn', ar: 'howToAr' },
    { key: 'storage', en: 'storageEn', ar: 'storageAr' },
  ] as const;

  protected readonly products = signal<Product[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly lines = signal<MasterItem[]>([]);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  protected search = '';
  protected lineId: string | null = null;
  protected includeInactive = false;
  protected form: ProductInput = this.blank();

  protected readonly lineLabelField = computed(() => (this.i18n.lang() === 'ar' ? 'nameAr' : 'nameEn'));
  protected readonly availabilityOptions = computed<{ label: string; value: AvailabilityOverride }[]>(() => [
    { label: this.i18n.t('products.av.auto'), value: 'auto' },
    { label: this.i18n.t('products.av.available'), value: 'available' },
    { label: this.i18n.t('products.av.unavailable'), value: 'unavailable' },
  ]);

  /** Optional so the screen also works outside the router. */
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    if (this.route) {
      // Emits at once, and again when the top bar search opens a result while this screen is already shown.
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        this.search = params.get('search') ?? '';
        this.reload();
      });
    } else {
      this.load();
    }
    this.admin.listMaster('product-lines').subscribe({ next: (l) => this.lines.set(l), error: () => undefined });
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  protected isText = (s: string | null): s is string => !!s;

  protected name(p: Product): string {
    return this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn;
  }

  protected lineName(p: Product): string {
    const l = this.lines().find((x) => x.id === p.lineId);
    return l ? (this.i18n.lang() === 'ar' ? l.nameAr : l.nameEn) : '—';
  }

  protected text(key: string): string {
    return ((this.form as unknown as Record<string, string | null>)[key]) ?? '';
  }

  protected setText(key: string, v: string): void {
    (this.form as unknown as Record<string, string | null>)[key] = v;
  }

  protected openForm(p: Product | null): void {
    this.editing.set(p);
    this.formError.set(null);
    this.errors.set({});
    if (p) {
      const { id: _id, availabilityOverride: _o, preOrder: _p, availableStock: _s, ...rest } = p;
      this.form = rest;
    } else {
      this.form = this.blank();
    }
    this.formOpen.set(true);
  }

  protected revalidate(): void {
    if (Object.keys(this.errors()).length) this.errors.set(validateProduct(this.form));
  }

  protected saveForm(): void {
    const errs = validateProduct(this.form);
    this.errors.set(errs);
    if (Object.keys(errs).length) return;
    const input: ProductInput = { ...this.form, code: this.form.code.trim(), nameEn: this.form.nameEn.trim(), nameAr: this.form.nameAr.trim() };
    const edit = this.editing();
    this.saving.set(true);
    (edit ? this.api.update(edit.id, input) : this.api.create(input)).subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t('products.saved') });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.formError.set(this.errorText(e));
      },
    });
  }

  /** The row shows the server's answer, so the Pre-order tag is always the server's derived value. */
  protected setAvailability(p: Product, value: AvailabilityOverride): void {
    if (value === p.availabilityOverride) return;
    this.api.setAvailability(p.id, value).subscribe({
      next: (saved) => {
        this.products.update((list) => list.map((x) => (x.id === saved.id ? saved : x)));
        this.notice.set({ severity: 'success', text: this.i18n.t('products.availabilitySaved') });
      },
      error: (e) => {
        this.products.update((list) => [...list]);   // put the select back to the saved value
        this.notice.set({ severity: 'error', text: this.errorText(e) });
      },
    });
  }

  private load(): void {
    this.api.list({ lineId: this.lineId, search: this.search, includeInactive: this.canManage && this.includeInactive, skip: this.first(), take: PAGE_SIZE }).subscribe({
      next: (r) => {
        this.products.set(r.items);
        this.total.set(r.total);
      },
      error: (e) => this.notice.set({ severity: 'error', text: this.errorText(e) }),
    });
  }

  private errorText(e: unknown): string {
    if (e instanceof HttpErrorResponse && e.status === 409) {
      const m = (e.error as { error?: unknown } | null)?.error;
      return typeof m === 'string' ? m : this.i18n.t('products.err.duplicate');
    }
    return serverMessage(e) ?? this.i18n.t(adminErrorKey(e));
  }

  private blank(): ProductInput {
    return {
      code: '', lineId: '', nameEn: '', nameAr: '', dose: null, pack: null, pharmacyPrice: 0, publicPrice: 0, productDiscountPct: 0,
      descriptionEn: null, descriptionAr: null, useEn: null, useAr: null, howToEn: null, howToAr: null, storageEn: null, storageAr: null, active: true,
    };
  }

  protected readonly filterTarget = this;
  protected readonly savedFields: FilterField[] = [
    { key: 'search', label: 'common.search' },
    { key: 'lineId', label: 'products.allLines', text: (v: unknown) => { const l = this.lines().find((x) => x.id === v); return l && l[this.lineLabelField()]; } },
    { key: 'includeInactive', label: 'products.showInactive' },
  ];
}
