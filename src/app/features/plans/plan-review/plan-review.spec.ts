import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../../../core/config/app-config.service';
import { countChanges, isOutside, toDraft, validateReject, Plan } from '../../../core/plans/plans.api';
import { Plans } from '../plans/plans';

const plan: Plan = {
  id: 'p1', repId: 'r1', repName: 'Rep', weekStart: '2026-12-06', status: 'submitted', submittedAt: null, decidedBy: null, decidedAt: null, rejectReason: null,
  stats: { visits: 2, doctors: 2, pharmacyVisits: 0, outsideHours: 0, classATotal: 0, classACovered: 0 }, events: [],
  days: [{ day: '2026-12-09', dayType: 'field', note: null, items: [
    { id: 'a', day: '2026-12-09', time: '10:00', doctorId: 'd1', pharmacyId: null, name: 'A', classCode: 'A', outsideHours: false, outsideReason: null },
    { id: 'b', day: '2026-12-09', time: '11:00', doctorId: 'd2', pharmacyId: null, name: 'B', classCode: null, outsideHours: false, outsideReason: null }] }],
};

describe('plans helpers', () => {
  it('judges outside hours with inclusive edges and weekdays', () => {
    const d = { id: 'd1', name: 'A', classCode: null, visitDays: [3], visitFrom: '10:00', visitTo: '14:00' };
    expect(isOutside(d, '2026-12-09', '10:00')).toBe(false);
    expect(isOutside(d, '2026-12-09', '14:01')).toBe(true);
    expect(isOutside(d, '2026-12-10', '11:00')).toBe(true);
  });
  it('counts removed, added and moved visits', () => {
    const d = toDraft(plan);
    d[0].items[0].time = '12:00';
    d[0].items = d[0].items.filter((i) => i.key !== 'b');
    d[0].items.push({ key: 'n', time: '09:00', doctorId: 'd3', pharmacyId: null, name: 'C', classCode: null, reason: '' });
    expect(countChanges(plan, d)).toEqual({ added: 1, removed: 1, moved: 1, dayTypes: 0 });
  });
  it('needs a reason of at least 10 characters to send back', () => {
    expect(validateReject('short')).toBe('plans.err.reasonShort');
    expect(validateReject('long enough reason')).toBeNull();
  });
});

describe('Plans list', () => {
  it('loads submitted plans first', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } }] });
    const f = TestBed.createComponent(Plans);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const r = http.expectOne((x) => x.url === '/api/plans');
    expect(r.request.params.get('status')).toBe('submitted');
    r.flush({ items: [{ id: 'p1', repId: 'r1', repName: 'Rep', weekStart: '2026-12-06', status: 'submitted', submittedAt: null, visits: 2, outsideHours: 1 }], total: 1 });
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('[data-testid="plan"]').length).toBe(1);
  });
});
