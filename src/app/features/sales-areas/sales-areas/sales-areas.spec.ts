import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { AppConfigService } from '../../../core/config/app-config.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { bulkSteps, validateArea } from '../../../core/sales-areas/sales-areas.api';
import { SalesAreas } from './sales-areas';

const area = { id: 'a1', code: 'N', nameEn: 'North', nameAr: 'شمال', active: true, pharmacyCount: 1 };
const row = { id: 'p1', systemCode: 'PH-1', name: 'Mock', salesAreaId: 'a1', teleSalesId: null, teleSalesName: null, salesRepId: null, salesRepName: null };

const user = (id: string, role: string, isActive = true) => ({ id, fullName: id, roles: [role], isActive });

function open(lang: 'en' | 'ar' = 'en', canListStaff = true) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: AuthService, useValue: { hasPermission: () => canListStaff } },
      { provide: I18nService, useValue: { lang: () => lang, t: (k: string) => k } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SalesAreas);
  f.detectChanges();
  http.expectOne((r) => r.url === '/api/sales/areas').flush([area]);
  if (canListStaff) http.expectOne((r) => r.url === '/api/admin/users').flush({ items: [user('t1', 'tele_sales'), user('r1', 'sales_rep'), user('x', 'tele_sales', false)], total: 3 });
  else http.expectNone((r) => r.url === '/api/admin/users');
  http.expectOne((r) => r.url === '/api/sales/pharmacies').flush({ items: [row], total: 1 });
  f.detectChanges();
  return { http, f };
}

describe('sales area rules', () => {
  it('needs a code and both names', () => {
    expect(validateArea({ code: '', nameEn: 'a', nameAr: 'b', active: true })).toBe('salesAreas.err.code');
    expect(validateArea({ code: 'x', nameEn: 'a', nameAr: ' ', active: true })).toBe('salesAreas.err.name');
    expect(validateArea({ code: 'x', nameEn: 'a', nameAr: 'b', active: true })).toBeNull();
  });
  it('sends only the fields being changed, and nothing without a selection', () => {
    expect(bulkSteps([], 'a1', '', '')).toEqual([]);
    expect(bulkSteps(['p1'], '', '', '')).toEqual([]);
    expect(bulkSteps(['p1', 'p2'], 'a1', '', 'r1').map((s) => s.path)).toEqual(['p1/sales-area', 'p1/sales_rep', 'p2/sales-area', 'p2/sales_rep']);
  });
});

describe('SalesAreas screen', () => {
  it('shows the area name in the current language', () => {
    const { f } = open('ar');
    expect(f.nativeElement.querySelector('[data-testid="pharmacy"]').textContent).toContain('شمال');
  });

  it('reassigns the selected pharmacies and reloads', () => {
    const { http, f } = open();
    f.componentInstance.toggleAll();
    f.componentInstance.toTele = 't1';
    f.componentInstance.assign();
    const r = http.expectOne('/api/sales/pharmacies/p1/tele_sales');
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ userId: 't1' });
    r.flush(true);
    http.expectOne((x) => x.url === '/api/sales/areas').flush([area]);
    http.expectOne((x) => x.url === '/api/sales/pharmacies').flush({ items: [row], total: 1 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="message"]').textContent).toContain('salesAreas.assigned');
  });

  it('says how much was applied when some changes fail', () => {
    const { http, f } = open();
    f.componentInstance.toggleAll();
    f.componentInstance.toArea = 'a1';
    f.componentInstance.toTele = 't1';
    f.componentInstance.assign();
    http.expectOne('/api/sales/pharmacies/p1/sales-area').flush({}, { status: 400, statusText: 'Bad' });
    http.expectOne('/api/sales/pharmacies/p1/tele_sales').flush(true);
    http.expectOne((x) => x.url === '/api/sales/areas').flush([area]);
    http.expectOne((x) => x.url === '/api/sales/pharmacies').flush({ items: [row], total: 1 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="message"]').textContent).toContain('salesAreas.partial 1/2');
  });

  it('does not ask for the user list without users.manage', () => {
    const { f } = open('en', false);
    expect(f.nativeElement.querySelector('[data-testid="no-staff"]')).not.toBeNull();
  });

  it('reports a duplicate code on save', () => {
    const { http, f } = open();
    f.componentInstance.edit({ ...area });
    f.componentInstance.save();
    http.expectOne('/api/sales/areas/a1').flush({}, { status: 409, statusText: 'Conflict' });
    expect(f.componentInstance.formError()).toBe('salesAreas.err.duplicate');
  });
});
