import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { LinkedPharmacy } from '../../../core/district/district.api';
import { NearbyPharmacies } from './nearby-pharmacies';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const pharmacy = (over: Partial<LinkedPharmacy> = {}): LinkedPharmacy => ({
  id: 'ph1', systemCode: 'PH-20401', name: 'Mock Pharmacy 1', areaName: 'Mock Area 1', governorate: 'Mock Governorate', address: '1 Mock Street', addedBy: null, phone: '01000000001', appRegistered: true, doctors: ['Dr Mock 1', 'Dr Mock 3'], lastMonthSales: 12500, ...over,
});

type Cmp = { search: string; find(): void; openAdd(): void; add(): void; form: { name: string; areaId: string; address: string; phone: string } };

function open(items: LinkedPharmacy[], perms: string[] = []) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } }] });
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
    const { el } = open([pharmacy({ phone: null, doctors: [], lastMonthSales: null, areaName: null, governorate: null, address: null, appRegistered: false })]);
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

  it('shows the address, governorate and who added a pharmacy', () => {
    const { el } = open([pharmacy({ addedBy: 'Mock Medical Rep 1' })]);
    expect(q(el, 'pharmacy')?.textContent).toContain('1 Mock Street');
    expect(q(el, 'pharmacy')?.textContent).toContain('Mock Governorate');
    expect(q(el, 'added-by')).not.toBeNull();
  });

  it('offers adding a pharmacy only with permission', () => {
    expect(q(open([pharmacy()]).el, 'add')).toBeNull();
    TestBed.resetTestingModule();
    expect(q(open([pharmacy()], ['pharmacies.manage']).el, 'add')).not.toBeNull();
  });

  it('checks the form, then adds the pharmacy and reloads the list', () => {
    const { ctrl, f, cmp } = open([pharmacy()], ['pharmacies.manage']);
    cmp.openAdd();
    ctrl.expectOne((r) => r.url.endsWith('/pharmacies/areas')).flush([{ id: 'a1', name: 'Mock Area 1', governorate: 'Mock Governorate' }]);
    cmp.add(); f.detectChanges();
    ctrl.expectNone((r) => r.method === 'POST');
    expect(document.querySelector('[data-testid="form-error"]')).not.toBeNull();
    cmp.form = { name: ' Al Salam ', areaId: 'a1', address: '9 Street', phone: '' };
    cmp.add();
    const req = ctrl.expectOne((r) => r.url.endsWith('/pharmacies/linked') && r.method === 'POST');
    expect(req.request.body).toEqual({ name: 'Al Salam', areaId: 'a1', address: '9 Street', phone: null });
    req.flush(pharmacy({ systemCode: 'PH-20406' }));
    ctrl.expectOne((r) => r.url.endsWith('/pharmacies/linked') && r.method === 'GET').flush({ items: [pharmacy()], total: 1 });
    f.detectChanges();
    expect(q(f.nativeElement, 'notice')).not.toBeNull();
  });

  it('shows the server message when the pharmacy is refused', () => {
    const { ctrl, f, cmp } = open([pharmacy()], ['pharmacies.manage']);
    cmp.openAdd();
    ctrl.expectOne((r) => r.url.endsWith('/pharmacies/areas')).flush([]);
    cmp.form = { name: 'Al Salam', areaId: 'a1', address: '9 Street', phone: '' };
    cmp.add();
    ctrl.expectOne((r) => r.method === 'POST').flush({ error: 'Choose an area.' }, { status: 400, statusText: 'Bad Request' });
    f.detectChanges();
    expect(document.querySelector('[data-testid="form-error"]')?.textContent).toContain('Choose an area.');
  });
});
