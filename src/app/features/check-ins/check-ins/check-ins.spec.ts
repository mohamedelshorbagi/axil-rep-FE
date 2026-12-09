import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { addReps, Delivery } from '../../../core/check-ins/check-ins.api';
import { AppConfigService } from '../../../core/config/app-config.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { CheckIns } from './check-ins';

const row = (id: string, flagged: boolean, checkInCount = 1): Delivery => ({
  id, orderNo: 1, pharmacyName: 'Mock', assignedTo: 'r1', repName: 'Rep', status: 'checked_in', assignedAt: '2026-12-06T10:00:00Z', checkInCount, flagged,
});
const checkIn = { id: 'c1', distanceM: 180.4, withinZone: false, reason: 'back door', mockLocation: true, createdAt: '2026-12-06T11:00:00Z' };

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
  http.expectOne((r) => r.url === '/api/deliveries').flush({ items: [row('a', false), row('b', true), row('c', false, 0)], total: 3 });
  http.expectOne('/api/deliveries/b').flush({ delivery: row('b', true), checkIns: [checkIn] });
  f.detectChanges();
  return { http, f };
}

describe('CheckIns', () => {
  it('highlights flagged deliveries and shows why without a click', () => {
    const { f } = open();
    const rows = f.nativeElement.querySelectorAll('[data-testid="delivery"]');
    expect([...rows].map((r: Element) => r.classList.contains('flagged'))).toEqual([false, true, false]);
    expect(f.nativeElement.querySelectorAll('[data-testid="far"]').length).toBe(1);
    expect(f.nativeElement.querySelectorAll('[data-testid="mock"]').length).toBe(1);
    expect(f.nativeElement.querySelectorAll('[data-testid="show"]').length).toBe(1);
  });

  it('loads the check-ins of another delivery on request', () => {
    const { http, f } = open();
    f.nativeElement.querySelector('[data-testid="show"]').click();
    http.expectOne('/api/deliveries/a').flush({ delivery: row('a', false), checkIns: [{ ...checkIn, id: 'c2', withinZone: true, mockLocation: false }] });
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('[data-testid="check-in"]').length).toBe(2);
  });

  it('filters with the backend parameter names', () => {
    const { http, f } = open();
    f.componentInstance.filters = { repId: 'r1', from: '2026-12-01', to: '2026-12-06', flaggedOnly: true };
    f.componentInstance.reload();
    const r = http.expectOne((x) => x.url === '/api/deliveries');
    expect(r.request.params.get('repId')).toBe('r1');
    expect(r.request.params.get('from')).toBe('2026-12-01');
    expect(r.request.params.get('to')).toBe('2026-12-06');
    expect(r.request.params.get('flagged')).toBe('true');
    r.flush({ items: [], total: 0 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="empty"]')).not.toBeNull();
  });

  it('keeps each rep once in the filter', () => {
    expect(addReps([{ id: 'r1', fullName: 'Rep' }], [row('a', false), row('b', false)])).toEqual([{ id: 'r1', fullName: 'Rep' }]);
  });
});
