import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { defaultFilters, reportParams, validateFilters } from '../../../core/reports/reports.api';
import { Reports } from './reports';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('report helpers', () => {
  it('starts with the last month', () => {
    expect(defaultFilters('2026-12-07')).toMatchObject({ from: '2026-11-07', to: '2026-12-07', groupBy: 'month', type: 'doctor', days: 30 });
  });
  it('checks only the filters a report takes', () => {
    const f = defaultFilters('2026-12-07');
    expect(validateFilters('sales', f)).toBeNull();
    expect(validateFilters('sales', { ...f, from: '2027-01-01' })).toBe('reports.err.order');
    expect(validateFilters('visits', { ...f, to: '' })).toBe('reports.err.period');
    expect(validateFilters('notVisited', { ...f, days: 0 })).toBe('reports.err.days');
    expect(validateFilters('notVisited', { ...f, from: '' })).toBeNull();
    expect(validateFilters('stock', { ...f, expiringInDays: -1 })).toBe('reports.err.expiring');
    expect(validateFilters('stock', { ...f, expiringInDays: null })).toBeNull();
  });
  it('builds the query for each report', () => {
    const f = defaultFilters('2026-12-07');
    expect(reportParams('sales', f, 'csv').toString()).toBe('from=2026-11-07&to=2026-12-07&groupBy=month&format=csv');
    expect(reportParams('notVisited', f, '').toString()).toBe('type=doctor&days=30');
    expect(reportParams('stock', { ...f, expiringInDays: 90 }, 'html', 'ar').toString()).toBe('expiringInDays=90&format=html&lang=ar');
  });
});

describe('Reports screen', () => {
  function open() {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Reports);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { choose(k: string): void; run(): void; f: { from: string } } };
  }

  it('runs the chosen report with its filters and shows the rows', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.run();
    const req = ctrl.expectOne((r) => r.url.endsWith('/reports/sales'));
    expect(req.request.params.get('groupBy')).toBe('month');
    req.flush({ title: 'Sales by month', columns: ['month', 'name', 'orders', 'amount_egp'], rows: [['2026-11', 'Nov', 3, 150.5], ['2026-12', 'Dec', 1, 20]] });
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="row"]').length).toBe(2);
    expect(q(el, 'result')?.textContent).toContain('150.5');
  });

  it('shows the filters of the chosen report and says when there are no rows', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.choose('notVisited');
    f.detectChanges();
    expect(q(el, 'days')).not.toBeNull();
    expect(q(el, 'from')).toBeNull();
    cmp.run();
    ctrl.expectOne((r) => r.url.endsWith('/reports/not-visited') && r.params.get('type') === 'doctor').flush({ title: 'x', columns: ['code'], rows: [] });
    f.detectChanges();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('does not call the server for bad dates, and explains a refusal', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.f.from = '2999-01-01';
    cmp.run();
    ctrl.expectNone((r) => r.url.includes('/reports/'));
    f.detectChanges();
    expect(q(el, 'error')).not.toBeNull();
    cmp.f.from = '2026-11-01';
    cmp.run();
    ctrl.expectOne((r) => r.url.endsWith('/reports/sales')).flush({ error: 'x' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(q(el, 'error')).not.toBeNull();
  });
});
