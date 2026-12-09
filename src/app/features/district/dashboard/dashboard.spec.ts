import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { DistrictDashboard } from '../../../core/district/district.api';
import { DistrictHome } from './dashboard';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const rep = (over: Partial<DistrictDashboard['reps'][number]>) => ({ repId: 'r', repName: 'Rep', planned: 40, done: 36, doctors: 30, covered: 24, offSchedule: 1, samples: 100, lastSync: new Date().toISOString(), ...over });
const data = (): DistrictDashboard => ({
  month: '2026-12', repCount: 3, doctorCount: 93,
  adherence: { done: 100, planned: 125, previousPct: 77 },
  coverage: { covered: 70, total: 93 },
  offSchedule: { count: 5, previous: 8 },
  samplesGiven: { units: 1234, products: 3 },
  visitsPerDay: [{ day: '2026-12-01', planned: 8, done: 6 }, { day: '2026-12-02', planned: 8, done: 4 }],
  coverageByClass: [{ classCode: 'A', covered: 20, total: 24 }, { classCode: 'C', covered: 5, total: 29 }],
  sales: { elapsedDays: 50, periodDays: 100, lines: [{ name: 'Line A', actual: 400, target: 1000 }, { name: 'Line B', actual: 600, target: 1000 }] },
  reps: [rep({ repId: 'r1', repName: 'Steady', done: 40 }), rep({ repId: 'r2', repName: 'Behind', done: 20 }), rep({ repId: 'r3', repName: 'Offline', done: 30, lastSync: null })],
});

function open(body: DistrictDashboard | 'fail') {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePrimeNG()] });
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
    expect(q(el, 'kpi-adherence')?.textContent).toContain('100 / 125');
    expect(q(el, 'delta')?.textContent).toContain('+3');
    expect(q(el, 'kpi-coverage')?.textContent).toContain('75%');
    expect(q(el, 'kpi-off')?.textContent).toContain('5');
    expect(q(el, 'kpi-samples')?.textContent).toContain('1,234');
    expect(q(el, 'kpi-forecast')?.textContent).toContain('2,000');
    expect(q(el, 'scope')?.textContent).toContain('3');
  });

  it('puts the rep with the lowest adherence first and flags a rep who never synced', () => {
    const { el } = open(data());
    const rows = [...el.querySelectorAll('[data-testid="rep"]')];
    expect(rows.map((r) => r.querySelector('td')?.textContent?.trim())).toEqual(['Behind', 'Offline', 'Steady']);
    expect(rows[1].querySelectorAll('td')[6].classList.contains('warn')).toBe(true);
    expect(rows[2].querySelectorAll('td')[6].classList.contains('warn')).toBe(false);
  });

  it('names the product line furthest behind its target', () => {
    const { el } = open(data());
    expect(q(el, 'headline')?.textContent).toContain('Line A');
    expect(q(el, 'headline')?.textContent).toContain('80%');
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
});
