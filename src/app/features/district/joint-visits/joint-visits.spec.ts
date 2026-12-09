import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { JointVisit } from '../../../core/district/district.api';
import { JointVisits, validProposal } from './joint-visits';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const visit = (over: Partial<JointVisit> = {}): JointVisit => ({ id: 'j1', repId: 'r1', repName: 'Rep One', doctorName: 'Dr Mock 1', requestedFor: '2026-12-12T10:00:00Z', reason: 'Wants to meet the manager', status: 'pending', proposedFor: null, ...over });

type Cmp = { confirm(j: JointVisit): void; askPropose(j: JointVisit): void; propose(): void; proposal: string; setStatus(s: string): void };

function open(items: JointVisit[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(JointVisits);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/joint-visits') && r.params.get('status') === 'pending').flush({ items, total: items.length });
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
}

describe('validProposal', () => {
  it('accepts a real date and time in the future only', () => {
    const now = Date.parse('2026-12-10T08:00:00Z');
    expect(validProposal('2026-12-11T09:00', now)).toBe(true);
    expect(validProposal('2026-12-09T09:00', now)).toBe(false);
    expect(validProposal('', now)).toBe(false);
    expect(validProposal('soon', now)).toBe(false);
  });
});

describe('Joint visits screen', () => {
  it('lists the waiting requests with confirm and propose', () => {
    const { el } = open([visit(), visit({ id: 'j2', doctorName: 'Dr Mock 2' })]);
    expect(el.querySelectorAll('[data-testid="joint"]').length).toBe(2);
    expect(q(el, 'confirm')).not.toBeNull();
    expect(q(el, 'propose')).not.toBeNull();
  });

  it('says so when nothing is waiting', () => {
    const { el } = open([]);
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('confirms a request, then reloads the list', () => {
    const { ctrl, f, el, cmp } = open([visit()]);
    cmp.confirm(visit());
    ctrl.expectOne((r) => r.url.endsWith('/joint-visits/j1/confirm') && r.method === 'POST').flush(visit({ status: 'confirmed' }));
    ctrl.expectOne((r) => r.url.endsWith('/joint-visits') && r.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')?.textContent).toBeTruthy();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('refuses a proposed time that has passed and sends a good one as a date-time', () => {
    const { ctrl, f, cmp } = open([visit()]);
    cmp.askPropose(visit());
    cmp.proposal = '2020-01-01T09:00';
    cmp.propose(); f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/propose'));
    expect(document.querySelector('[data-testid="propose-error"]')).not.toBeNull();
    const later = new Date(Date.now() + 2 * 864e5);
    cmp.proposal = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}T09:00`;
    cmp.propose();
    const req = ctrl.expectOne((r) => r.url.endsWith('/joint-visits/j1/propose'));
    expect((req.request.body as { at: string }).at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    req.flush(visit({ proposedFor: later.toISOString() }));
    ctrl.expectOne((r) => r.url.endsWith('/joint-visits') && r.method === 'GET').flush({ items: [], total: 0 });
  });

  it('shows the answered requests on the other tab without action buttons', () => {
    const { ctrl, f, el, cmp } = open([visit()]);
    cmp.setStatus('confirmed');
    ctrl.expectOne((r) => r.url.endsWith('/joint-visits') && r.params.get('status') === 'confirmed').flush({ items: [visit({ status: 'confirmed' })], total: 1 });
    f.detectChanges();
    expect(q(el, 'joint')).not.toBeNull();
    expect(q(el, 'confirm')).toBeNull();
  });
});
