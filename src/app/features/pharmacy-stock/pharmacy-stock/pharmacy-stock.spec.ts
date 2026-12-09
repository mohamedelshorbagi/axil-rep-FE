import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { addCount, isQuantity, validateCounts } from '../../../core/pharmacy-stock/pharmacy-stock.api';
import { PharmacyStock } from './pharmacy-stock';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const prod = { id: 'p1', code: 'A1', nameEn: 'Aspirin', nameAr: 'أسبرين' };

describe('pharmacy stock helpers', () => {
  it('accepts whole counts from 0 to a million', () => {
    expect(isQuantity(0)).toBe(true);
    expect(isQuantity(1_000_000)).toBe(true);
    expect(isQuantity(1_000_001)).toBe(false);
    expect(isQuantity(1.5)).toBe(false);
    expect(isQuantity(-1)).toBe(false);
    expect(isQuantity(null)).toBe(false);
  });
  it('checks the counts', () => {
    const row = { productId: 'p', code: 'c', nameEn: 'n', nameAr: 'ن', quantity: 3 };
    expect(validateCounts([])).toBe('pstock.err.none');
    expect(validateCounts([row])).toBeNull();
    expect(validateCounts([{ ...row, quantity: null }])).toBe('pstock.err.quantity');
    expect(validateCounts(Array.from({ length: 201 }, () => row))).toBe('pstock.err.many');
  });
  it('adds a product once', () => {
    const one = addCount([], prod);
    expect(one.length).toBe(1);
    expect(addCount(one, prod)).toBe(one);
  });
});

describe('Pharmacy stock screen', () => {
  type Cmp = { pharmacySearch: string; productSearch: string; findPharmacies(): void; findProducts(): void; choose(p: unknown): void; add(p: unknown): void; save(): void; draft(): { quantity: number | null }[] };
  const pharmacy = { id: 'ph1', systemCode: 'P-1', name: 'Nile Pharmacy', salesAreaId: null, teleSalesId: null, teleSalesName: null, salesRepId: null, salesRepName: null };
  const stock = [{ productId: 'p1', code: 'A1', nameEn: 'Aspirin', nameAr: 'أسبرين', quantity: 12, recordedAt: '2026-12-05T08:00:00Z', visitId: null }];

  function open(perms: string[]) {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } }] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(PharmacyStock);
    f.detectChanges();
    const cmp = f.componentInstance as unknown as Cmp;
    cmp.pharmacySearch = 'nile'; cmp.findPharmacies();
    ctrl.expectOne((r) => r.url.endsWith('/sales/pharmacies')).flush({ items: [pharmacy], total: 1 });
    cmp.choose(pharmacy);
    ctrl.expectOne((r) => r.url.endsWith('/pharmacy-stock/ph1')).flush(stock);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp };
  }

  it('shows the latest counts and hides recording without pharmacy_stock.record', () => {
    const { el } = open(['pharmacy_stock.view']);
    expect(q(el, 'chosen')?.textContent).toContain('Nile Pharmacy');
    expect(el.querySelectorAll('[data-testid="line"]').length).toBe(1);
    expect(q(el, 'qty')?.textContent).toContain('12');
    expect(q(el, 'record')).toBeNull();
  });

  it('says why the pharmacy search failed instead of showing an empty list', () => {
    const { ctrl, f, el, cmp } = open(['pharmacy_stock.view']);
    cmp.pharmacySearch = 'x'; cmp.findPharmacies();
    ctrl.expectOne((r) => r.url.endsWith('/sales/pharmacies')).flush({}, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(q(el, 'search-error')).not.toBeNull();
  });

  it('shows the history of a product', () => {
    const { ctrl, f, el } = open(['pharmacy_stock.view']);
    (el.querySelector('[data-testid="history"] button') as HTMLButtonElement).click();
    ctrl.expectOne((r) => r.url.endsWith('/pharmacy-stock/ph1/products/p1')).flush([{ id: 'h1', quantity: 12, visitId: null, recordedBy: null, recordedAt: '2026-12-05T08:00:00Z' }, { id: 'h2', quantity: 8, visitId: null, recordedBy: null, recordedAt: '2026-11-20T08:00:00Z' }]);
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="history-row"]').length).toBe(2);
  });

  it('does not save an empty count or a missing quantity, then records the counts', () => {
    const { ctrl, f, el, cmp } = open(['pharmacy_stock.record']);
    cmp.save(); f.detectChanges();
    expect(q(el, 'form-error')).not.toBeNull();
    cmp.productSearch = 'asp'; cmp.findProducts();
    ctrl.expectOne((r) => r.url.endsWith('/catalog/products')).flush({ items: [prod], total: 1 });
    cmp.add(prod); f.detectChanges();
    cmp.save();
    ctrl.expectNone((r) => r.method === 'POST');
    cmp.draft()[0].quantity = 7;
    cmp.save();
    const r = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/pharmacy-stock'));
    expect(r.request.body).toMatchObject({ pharmacyId: 'ph1', visitId: null, items: [{ productId: 'p1', quantity: 7 }] });
    expect(typeof r.request.body.items[0].clientRecordId).toBe('string');
    r.flush({ saved: 1, duplicates: 0 });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/pharmacy-stock/ph1')).flush(stock);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="draft-row"]').length).toBe(0);
  });
});
