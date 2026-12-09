import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { AppConfigService } from '../../../core/config/app-config.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Visit } from '../../../core/visits/visits.api';
import { Visits } from './visits';

const visit = (id: string, over: Partial<Visit> = {}): Visit => ({
  id, repId: 'r1', repName: 'Rep', doctorName: 'Dr Mock', pharmacyName: null, status: 'completed', latitude: 30.1, longitude: 31.2,
  distanceM: 40, withinZone: true, reason: null, mockLocation: false, createdAt: '2026-12-06T10:00:00Z', completedAt: null, signatureFileId: null, ...over,
});

function open(manager: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
      { provide: AuthService, useValue: { hasPermission: () => manager } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Visits);
  f.detectChanges();
  http.expectOne((r) => r.url === '/api/visits').flush({ items: [visit('a'), visit('b', { withinZone: false, mockLocation: true, reason: 'back door' })], total: 2 });
  f.detectChanges();
  const all = (id: string) => f.nativeElement.querySelectorAll(`[data-testid="${id}"]`);
  return { http, f, all };
}

describe('Visits', () => {
  it('highlights flagged visits and links every check-in to a map', () => {
    const { all } = open(true);
    expect([...all('visit')].map((r: Element) => r.classList.contains('flagged'))).toEqual([false, true]);
    expect(all('far').length).toBe(1);
    expect(all('mock').length).toBe(1);
    expect(all('map-link')[0].getAttribute('href')).toContain('mlat=30.1&mlon=31.2');
    expect(all('rep').length).toBe(1);
  });

  it('gives a rep their own view without a rep filter or column', () => {
    const { f, all } = open(false);
    expect(all('rep').length).toBe(0);
    expect(f.nativeElement.querySelector('h1').textContent).toContain('visits.mine');
    expect(f.nativeElement.querySelectorAll('thead th').length).toBe(5);
  });

  it('shows the report and samples of a visit', () => {
    const { http, f, all } = open(true);
    all('open')[0].click();
    http.expectOne('/api/visits/a').flush({
      visit: visit('a'), report: { notes: 'Went well', nextAction: null, nextVisitDate: null },
      samples: [{ id: 's1', code: 'M1', nameEn: 'Mock product', nameAr: 'م', units: 3 }], voiceNotes: [],
    });
    f.detectChanges();
    expect(all('detail')[0].textContent).toContain('Went well');
    expect(all('sample')[0].textContent).toContain('Mock product × 3');
    all('open')[0].click();
    f.detectChanges();
    expect(all('detail').length).toBe(0);
  });

  it('filters with the backend parameter names', () => {
    const { http, f, all } = open(true);
    f.componentInstance.filters = { status: 'completed', repId: 'r1', from: '2026-12-01', to: '2026-12-06', flaggedOnly: true };
    f.componentInstance.reload();
    const r = http.expectOne((x) => x.url === '/api/visits');
    for (const [k, v] of [['status', 'completed'], ['repId', 'r1'], ['from', '2026-12-01'], ['to', '2026-12-06'], ['flagged', 'true']]) expect(r.request.params.get(k)).toBe(v);
    r.flush({ items: [], total: 0 });
    f.detectChanges();
    expect(all('empty').length).toBe(1);
  });
});
