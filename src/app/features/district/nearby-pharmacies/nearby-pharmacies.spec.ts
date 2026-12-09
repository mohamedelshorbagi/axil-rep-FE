import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { LinkedPharmacy } from '../../../core/district/district.api';
import { NearbyPharmacies } from './nearby-pharmacies';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const pharmacy = (over: Partial<LinkedPharmacy> = {}): LinkedPharmacy => ({
  id: 'ph1', systemCode: 'PH-20401', name: 'Mock Pharmacy 1', areaName: 'Mock Area 1', phone: '01000000001', appRegistered: true, doctors: ['Dr Mock 1', 'Dr Mock 3'], lastMonthSales: 12500, ...over,
});

type Cmp = { search: string; find(): void };

function open(items: LinkedPharmacy[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(NearbyPharmacies);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/pharmacies/linked') && !r.params.has('search')).flush({ items, total: items.length });
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
}

describe('Pharmacies near doctors screen', () => {
  it('lists each pharmacy with its code, linked doctors and last month sales', () => {
    const { el } = open([pharmacy()]);
    const row = q(el, 'pharmacy')!;
    expect(row.textContent).toContain('PH-20401');
    expect(row.textContent).toContain('Dr Mock 1, Dr Mock 3');
    expect(row.textContent).toContain('12,500');
  });

  it('shows a dash where a pharmacy has no phone, no doctor or no sales yet', () => {
    const { el } = open([pharmacy({ phone: null, doctors: [], lastMonthSales: null, areaName: null, appRegistered: false })]);
    const cells = [...q(el, 'pharmacy')!.querySelectorAll('td')].map((c) => c.textContent?.trim());
    expect(cells[2]).toBe('–');
    expect(cells[3]).toBe('–');
    expect(cells[5]).toBe('–');
    expect(cells[6]).toBe('–');
  });

  it('searches by name or code from the first page', () => {
    const { ctrl, f, el, cmp } = open([pharmacy()]);
    cmp.search = '  PH-204 ';
    cmp.find();
    const req = ctrl.expectOne((r) => r.url.endsWith('/pharmacies/linked') && r.params.has('search'));
    expect(req.request.params.get('search')).toBe('PH-204');
    expect(req.request.params.get('skip')).toBe('0');
    req.flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('says so when the list cannot be loaded', () => {
    const { ctrl, f, el, cmp } = open([pharmacy()]);
    cmp.find();
    ctrl.expectOne((r) => r.url.endsWith('/pharmacies/linked')).flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });
    f.detectChanges();
    expect(q(el, 'load-error')).not.toBeNull();
  });
});
