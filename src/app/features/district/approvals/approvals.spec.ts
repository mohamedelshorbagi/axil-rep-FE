import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { Approvals } from './approvals';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const ALL = ['plans.review', 'expenses.approve', 'marketing.manage', 'samples.manage', 'joint_visits.manage'];

type Cmp = { setKind(k: string): void; approve(a: unknown): void; askReject(a: unknown): void; reject(): void; reason: string; items(): { key: string; kind: string }[]; shown(): unknown[] };

function open(perms: string[], answers: Record<string, unknown> = {}, failing: string[] = []) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } }] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Approvals);
  f.detectChanges();
  const body: Record<string, unknown> = {
    '/plans': { items: [{ id: 'pl1', repId: 'r1', repName: 'Rep One', weekStart: '2026-12-06', status: 'submitted', submittedAt: null, visits: 12, outsideHours: 0 }], total: 1 },
    '/expenses': { items: [{ id: 'e1', repId: 'r2', repName: 'Rep Two', typeNameEn: 'Fuel', typeNameAr: 'وقود', amount: 90, status: 'submitted' }], total: 1, totalAmount: 90 },
    '/marketing/requests': { items: [{ id: 'm1', repId: 'r1', repName: 'Rep One', doctorName: 'Dr Mock', activity: 'Dinner', requestedAmount: 500, status: 'pending' }], total: 1 },
    '/samples/requests': { items: [{ id: 's1', repId: 'r2', repName: 'Rep Two', productName: 'Mock Product', units: 30, status: 'pending' }], total: 1 },
    '/joint-visits': { items: [{ id: 'j1', repId: 'r1', repName: 'Rep One', doctorName: 'Dr Mock 3', status: 'pending' }], total: 1 },
    ...answers,
  };
  for (const url of Object.keys(body)) {
    const wanted = (url === '/plans' && perms.includes('plans.review')) || (url === '/expenses' && perms.includes('expenses.approve')) || (url === '/marketing/requests' && perms.includes('marketing.manage'))
      || (url === '/samples/requests' && perms.includes('samples.manage')) || (url === '/joint-visits' && perms.includes('joint_visits.manage'));
    if (!wanted) { ctrl.expectNone((r) => r.url.endsWith(url) && r.method === 'GET'); continue; }
    const r = ctrl.expectOne((x) => x.url.endsWith(url) && x.method === 'GET');
    if (failing.includes(url)) r.flush({ error: 'x' }, { status: 500, statusText: 'Server Error' }); else r.flush(body[url] as object);
  }
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
}

describe('Approvals inbox', () => {
  it('lists what is waiting from every source the manager can decide', () => {
    const { el, cmp } = open(ALL);
    expect(el.querySelectorAll('[data-testid="item"]').length).toBe(5);
    expect(cmp.items().map((i) => i.kind).sort()).toEqual(['expense', 'joint', 'marketing', 'plan', 'samples']);
    expect(q(el, 'tab-all')?.textContent).toContain('5');
    expect(q(el, 'tab-plan')?.textContent).toContain('1');
  });

  it('does not ask for sources the manager has no permission for', () => {
    const { el, cmp } = open(['expenses.approve']);
    expect(cmp.items().map((i) => i.kind)).toEqual(['expense']);
    expect(el.querySelectorAll('[data-testid="item"]').length).toBe(1);
  });

  it('shows the others when one source fails, and says so', () => {
    const { el } = open(ALL, {}, ['/marketing/requests']);
    expect(el.querySelectorAll('[data-testid="item"]').length).toBe(4);
    expect(q(el, 'partial')).not.toBeNull();
  });

  it('filters by kind', () => {
    const { f, el, cmp } = open(ALL);
    cmp.setKind('samples'); f.detectChanges();
    expect(el.querySelectorAll('[data-testid="item"]').length).toBe(1);
    expect(el.querySelector('[data-testid="item"]')?.textContent).toContain('Mock Product');
  });

  it('opens a plan for review instead of deciding it here', () => {
    const { el } = open(['plans.review']);
    const row = q(el, 'item')!;
    expect(row.querySelector('[data-testid="approve"]')).toBeNull();
    expect(row.querySelector('[data-testid="open"]')?.getAttribute('href')).toBe('/plans/pl1');
  });

  it('approves an expense and takes it off the list', () => {
    const { ctrl, f, el, cmp } = open(['expenses.approve']);
    cmp.approve(cmp.items()[0]);
    const req = ctrl.expectOne((r) => r.url.endsWith('/expenses/e1/decision'));
    expect(req.request.body).toEqual({ approve: true, reason: null });
    req.flush({});
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="item"]').length).toBe(0);
    expect(q(el, 'notice')).not.toBeNull();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('confirms a joint visit but offers no reject for it', () => {
    const { ctrl, el, cmp } = open(['joint_visits.manage']);
    expect(q(el, 'reject')).toBeNull();
    cmp.approve(cmp.items()[0]);
    ctrl.expectOne((r) => r.url.endsWith('/joint-visits/j1/confirm') && r.method === 'POST').flush({});
  });

  it('needs a reason to reject a sample request, then sends it', () => {
    const { ctrl, f, cmp } = open(['samples.manage']);
    cmp.askReject(cmp.items()[0]);
    cmp.reason = '   ';
    cmp.reject(); f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/decision'));
    expect(q(f.nativeElement, 'reject-error') ?? document.querySelector('[data-testid="reject-error"]')).not.toBeNull();
    cmp.reason = 'No stock left';
    cmp.reject();
    const req = ctrl.expectOne((r) => r.url.endsWith('/samples/requests/s1/decision'));
    expect(req.request.body).toEqual({ approve: false, reason: 'No stock left' });
    req.flush({});
  });

  it('shows the server message when a decision fails, and reloads', () => {
    const { ctrl, f, el, cmp } = open(['samples.manage']);
    cmp.approve(cmp.items()[0]);
    ctrl.expectOne((r) => r.url.endsWith('/samples/requests/s1/decision')).flush({ error: 'This request is already decided.' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((r) => r.url.endsWith('/samples/requests') && r.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')?.textContent).toContain('already decided');
  });
});
