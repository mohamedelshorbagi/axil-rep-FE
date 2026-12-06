import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { bulkBody, validateArea } from '../../core/sales-areas/sales-areas.api';
import { SalesAreas } from './sales-areas';

const area = { id: 'a1', code: 'N', nameEn: 'North', nameAr: 'شمال', active: true, pharmacyCount: 1 };
const row = { pharmacyId: 'p1', systemCode: 'PH-1', name: 'Mock', salesAreaId: 'a1', teleSalesId: null, teleSalesName: null, salesRepId: null, salesRepName: null };

function open(lang: 'en' | 'ar' = 'en') {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => lang, t: (k: string) => k } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SalesAreas);
  f.detectChanges();
  http.expectOne((r) => r.url === '/api/sales-areas').flush([area]);
  http.expectOne('/api/sales-areas/staff').flush({ teleSales: [{ id: 't1', fullName: 'Tele' }], salesReps: [] });
  http.expectOne((r) => r.url === '/api/sales-areas/pharmacies').flush({ items: [row], total: 1 });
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
    expect(bulkBody([], 'a1', '', '')).toBeNull();
    expect(bulkBody(['p1'], '', '', '')).toBeNull();
    expect(bulkBody(['p1'], '', 't1', '')).toEqual({ pharmacyIds: ['p1'], teleSalesId: 't1' });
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
    const r = http.expectOne((x) => x.method === 'PUT');
    expect(r.request.body).toEqual({ pharmacyIds: ['p1'], teleSalesId: 't1' });
    r.flush({ updated: 1 });
    http.expectOne((x) => x.url === '/api/sales-areas').flush([area]);
    http.expectOne((x) => x.url === '/api/sales-areas/pharmacies').flush({ items: [row], total: 1 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="message"]').textContent).toContain('salesAreas.assigned');
  });

  it('reports a duplicate code on save', () => {
    const { http, f } = open();
    f.componentInstance.edit({ ...area });
    f.componentInstance.save();
    http.expectOne('/api/sales-areas/a1').flush({}, { status: 409, statusText: 'Conflict' });
    expect(f.componentInstance.formError()).toBe('salesAreas.err.duplicate');
  });
});
