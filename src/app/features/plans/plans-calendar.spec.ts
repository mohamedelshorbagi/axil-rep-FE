import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { PlanSummary, calendarRows, threeWeeks, weekStartOf } from '../../core/plans/plans.api';
import { Plans } from './plans/plans';

const plan = (id: string, repId: string, repName: string, weekStart: string, status = 'approved', visits = 10): PlanSummary =>
  ({ id, repId, repName, weekStart, status, submittedAt: null, visits, outsideHours: 0 });

describe('plan calendar helpers', () => {
  it('starts the week on Sunday', () => {
    expect(weekStartOf('2026-12-07')).toBe('2026-12-06');   // a Monday
    expect(weekStartOf('2026-12-06')).toBe('2026-12-06');   // a Sunday
    expect(weekStartOf('2026-12-12')).toBe('2026-12-06');   // a Saturday
  });

  it('gives this week and the next two, across a year end', () => {
    expect(threeWeeks('2026-12-07')).toEqual(['2026-12-06', '2026-12-13', '2026-12-20']);
    expect(threeWeeks('2026-12-27')).toEqual(['2026-12-27', '2027-01-03', '2027-01-10']);
  });

  it('puts each rep on one row, in name order, with empty cells for missing weeks', () => {
    const w = ['2026-12-06', '2026-12-13', '2026-12-20'];
    const rows = calendarRows(w, [plan('a', 'r2', 'Zed', w[0]), plan('b', 'r1', 'Amr', w[1]), plan('c', 'r1', 'Amr', w[2])]);
    expect(rows.map((r) => r.repName)).toEqual(['Amr', 'Zed']);
    expect(rows[0].cells.map((c) => c?.id ?? null)).toEqual([null, 'b', 'c']);
    expect(rows[1].cells.map((c) => c?.id ?? null)).toEqual(['a', null, null]);
  });
});

describe('Plans calendar view', () => {
  it('loads the three weeks and shows a row per rep', () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Plans);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/plans') && r.params.get('status') === 'submitted').flush({ items: [], total: 0 });
    const cmp = f.componentInstance as unknown as { week: string; toggleView(): void };
    cmp.week = '2026-12-07';
    cmp.toggleView();
    const w = ['2026-12-06', '2026-12-13', '2026-12-20'];
    w.forEach((d, i) => ctrl.expectOne((r) => r.url.endsWith('/plans') && r.params.get('weekStart') === d && r.params.get('take') === '200')
      .flush({ items: i === 0 ? [plan('a', 'r1', 'Amr', d, 'submitted', 12)] : [], total: i === 0 ? 1 : 0 }));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="cal-week"]').length).toBe(3);
    expect(el.querySelectorAll('[data-testid="cal-row"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="cal-cell"]')[0].textContent).toContain('12');
    ctrl.verify();
  });
});
