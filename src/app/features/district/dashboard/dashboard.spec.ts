import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import en from '../../../../../public/i18n/en.json';
import { I18nService } from '../../../core/i18n/i18n.service';
import { DistrictDashboard } from '../../../core/district/district.api';
import { DistrictHome } from './dashboard';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const rep = (over: Partial<DistrictDashboard['reps'][number]>) => ({ repId: 'r', repName: 'Rep', planned: 40, done: 36, doctors: 30, covered: 24, offSchedule: 1, samples: 100, lastSync: new Date().toISOString(), ...over });
const data = (): DistrictDashboard => ({
  month: '2026-12', repCount: 3, doctorCount: 93,
  adherence: { done: 100, planned: 125, previousPct: 77 },
  coverage: { covered: 70, total: 93, previousPct: 73 },
  offSchedule: { count: 5, previous: 8 },
  samplesGiven: { units: 1234, products: 3, pendingRequests: 2 },
  visitsPerDay: [{ day: '2026-12-01', planned: 8, done: 6 }, { day: '2026-12-02', planned: 8, done: 4 }],
  coverageByClass: [{ classCode: 'A', covered: 20, total: 24 }, { classCode: 'C', covered: 5, total: 29 }],
  sales: { elapsedDays: 50, periodDays: 100, lines: [{ name: 'Line A', actual: 4_000_000, target: 10_000_000 }, { name: 'Line B', actual: 6_000_000, target: 10_000_000 }] },
  trends: { adherence: [0.7, 0.8], coverage: [0.7, 0.75], offSchedule: [8, 5], samples: [100, 120], sales: [1, 2] },
  weekPlans: { week: 50, dueDate: '2026-12-03', rows: [{ repId: 'r1', repName: 'Steady', status: 'approved', visits: 40 }, { repId: 'r2', repName: 'Behind', status: 'waiting', visits: 20 }, { repId: 'r3', repName: 'Offline', status: 'not_sent', visits: null }] },
  waiting: [{ kind: 'plan', repName: 'Behind', text: 'Week 50 plan', link: '/plans' }, { kind: 'samples', repName: 'Offline', text: 'More units', link: '/samples/requests' }],
  reps: [rep({ repId: 'r1', repName: 'Steady', done: 40 }), rep({ repId: 'r2', repName: 'Behind', done: 20 }), rep({ repId: 'r3', repName: 'Offline', done: 30, lastSync: null })],
});

function open(body: DistrictDashboard | 'fail') {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePrimeNG(), { provide: I18nService, useValue: { lang: signal('en'), t: (k: string) => (en as Record<string, string>)[k] ?? k } }] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(DistrictHome);
  f.detectChanges();
  const req = ctrl.expectOne((r) => r.url.endsWith('/district/dashboard'));
  if (body === 'fail') req.flush({ error: 'x' }, { status: 500, statusText: 'Server Error' }); else req.flush(body);
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, req };
}

describe('District dashboard', () => {
  it('asks for the current month and shows the five figures', () => {
    const { el, req } = open(data());
    expect(req.request.params.get('month')).toMatch(/^\d{4}-\d{2}$/);
    expect(q(el, 'kpi-adherence')?.textContent).toContain('80%');
    expect(q(el, 'kpi-adherence')?.textContent).toContain('100 of 125');
    expect(q(el, 'delta')?.textContent).toContain('+3');
    expect(q(el, 'kpi-coverage')?.textContent).toContain('75%');
    expect(q(el, 'kpi-off')?.textContent).toContain('5');
    expect(q(el, 'kpi-samples')?.textContent).toContain('1,234');
    expect(q(el, 'kpi-forecast')?.textContent).toContain('20.00');
    expect(q(el, 'scope')?.textContent).toContain('3');
  });

  it('puts the rep with the lowest adherence first and flags a rep who never synced', () => {
    const { el } = open(data());
    const rows = [...el.querySelectorAll('[data-testid="rep"]')];
    expect(rows.map((r) => r.querySelector('.who')?.lastChild?.textContent?.trim())).toEqual(['Behind', 'Offline', 'Steady']);
    expect(rows[1].querySelectorAll('td')[6].classList.contains('warn')).toBe(true);
    expect(rows[2].querySelectorAll('td')[6].classList.contains('warn')).toBe(false);
  });

  it('names the product line furthest behind its target', () => {
    const { el } = open(data());
    expect(q(el, 'headline')?.textContent).toMatch(/Q\d is on course for 100% of target, but Line A trails at 80%/);
    expect(el.querySelectorAll('[data-testid="line"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="class"]').length).toBe(2);
  });

  it('reloads when another month is chosen, and ignores a value that is not a month', () => {
    const { ctrl, f } = open(data());
    const cmp = f.componentInstance as unknown as { setMonth(m: string): void };
    cmp.setMonth('');
    ctrl.expectNone((r) => r.url.endsWith('/district/dashboard'));
    cmp.setMonth('2026-11');
    expect(ctrl.expectOne((r) => r.url.endsWith('/district/dashboard')).request.params.get('month')).toBe('2026-11');
  });

  it('says so when the figures cannot be loaded', () => {
    const { el } = open('fail');
    expect(q(el, 'load-error')).not.toBeNull();
    expect(q(el, 'kpi-adherence')).toBeNull();
  });

  it('shows how each figure moved against the month before, with an up or down mark', () => {
    const { el } = open(data());
    expect(q(el, 'delta-coverage')?.textContent).toContain('+2');
    expect(q(el, 'delta-coverage')?.classList.contains('up')).toBe(true);
    expect(q(el, 'delta-off')?.textContent).toContain('3 fewer than');
    expect(q(el, 'delta-off')?.classList.contains('up')).toBe(true);
    expect(q(el, 'delta-forecast')?.classList.contains('up')).toBe(true);
    expect(q(el, 'samples-waiting')?.textContent).toContain('2');
  });

  it('draws a ring per doctor class and says which class trails', () => {
    const { el } = open(data());
    expect(el.querySelectorAll('[data-testid="class"] circle.rv').length).toBe(2);
    expect(q(el, 'class-note')?.textContent).toContain('Class C trails. 24 of its 29 doctors');
  });

  it('lists the plans of the week with waiting first, and counts them in the title', () => {
    const { el } = open(data());
    expect(q(el, 'week-title')?.textContent).toContain('Week 50 plans: 1 approved, 1 waiting, 1 not sent');
    const rows = [...el.querySelectorAll('[data-testid="week-row"]')].map((r) => r.querySelector('.grow')?.textContent?.trim());
    expect(rows).toEqual(['Behind', 'Offline', 'Steady']);
  });

  it('lists what is waiting, with its count and a link to the inbox', () => {
    const { el } = open(data());
    expect(q(el, 'waiting-count')?.textContent?.trim()).toBe('2');
    expect(el.querySelectorAll('[data-testid="waiting"]').length).toBe(2);
    expect(q(el, 'to-approvals')?.getAttribute('href')).toBe('/approvals');
  });

  it('shows a progress bar for each rep, amber when behind', () => {
    const { el } = open(data());
    const bars = [...el.querySelectorAll('[data-testid="rep"] .barwrap i')] as HTMLElement[];
    expect(bars.map((b) => b.style.width)).toEqual(['50%', '75%', '100%']);
    expect(bars[0].classList.contains('amber')).toBe(true);
    expect(bars[2].classList.contains('amber')).toBe(false);
  });

  it('downloads the sales lines and the reps as files Excel opens', () => {
    const { f } = open(data());
    const saved: string[] = [];
    const urls: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { urls.push(b as Blob); return 'blob:x'; });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
    const cmp = f.componentInstance as unknown as { exportSales(): void; exportReps(): void };
    cmp.exportSales(); cmp.exportReps();
    expect(saved[0]).toMatch(/^sales-q\d-\d{4}-\d{2}\.csv$/);
    expect(saved[1]).toMatch(/^reps-\d{4}-\d{2}\.csv$/);
    expect(urls.length).toBe(2);
  });
});
