import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { CheckIns } from './check-ins';

const row = (id: string, farFromPharmacy: boolean, mockLocation: boolean) => ({
  id, repId: 'r1', repName: 'Rep', pharmacyName: 'Mock', orderNo: 1, at: '2026-12-06T10:00:00Z', distanceMeters: 20, farFromPharmacy, mockLocation, reason: null,
});

function open() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(CheckIns);
  f.detectChanges();
  http.expectOne('/api/check-ins/reps').flush([{ id: 'r1', fullName: 'Rep' }]);
  http.expectOne((r) => r.url === '/api/check-ins').flush({ items: [row('a', false, false), row('b', true, false), row('c', false, true)], total: 3 });
  f.detectChanges();
  return { http, f };
}

describe('CheckIns', () => {
  it('highlights only the flagged rows and names each flag', () => {
    const { f } = open();
    const rows = f.nativeElement.querySelectorAll('[data-testid="check-in"]');
    expect([...rows].map((r: Element) => r.classList.contains('flagged'))).toEqual([false, true, true]);
    expect(f.nativeElement.querySelectorAll('[data-testid="far"]').length).toBe(1);
    expect(f.nativeElement.querySelectorAll('[data-testid="mock"]').length).toBe(1);
  });

  it('filters by rep and dates', () => {
    const { http, f } = open();
    f.componentInstance.filters = { repId: 'r1', from: '2026-12-01', to: '2026-12-06', flaggedOnly: true };
    f.componentInstance.reload();
    const r = http.expectOne((x) => x.url === '/api/check-ins');
    expect(r.request.params.get('repId')).toBe('r1');
    expect(r.request.params.get('from')).toBe('2026-12-01');
    expect(r.request.params.get('to')).toBe('2026-12-06');
    expect(r.request.params.get('flaggedOnly')).toBe('true');
    r.flush({ items: [], total: 0 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="empty"]')).not.toBeNull();
  });
});
