import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { SampleRequest } from '../../../core/district/district.api';
import { SampleRequests } from './requests';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const req = (over: Partial<SampleRequest> = {}): SampleRequest => ({ id: 's1', repId: 'r1', repName: 'Rep One', productId: 'p1', productName: 'Mock Product 1', units: 60, reason: 'Launch visits', leftInBag: 6, status: 'pending', decidedAt: null, rejectReason: null, ...over });

type Cmp = { approve(r: SampleRequest): void; askReject(r: SampleRequest): void; reject(): void; reason: string; setStatus(s: string): void };

function open(items: SampleRequest[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SampleRequests);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/samples/requests') && r.params.get('status') === 'pending').flush({ items, total: items.length });
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
}

describe('Sample requests screen', () => {
  it('lists waiting requests with units and what is left in the bag', () => {
    const { el } = open([req(), req({ id: 's2', repName: 'Rep Two', leftInBag: 40 })]);
    const rows = el.querySelectorAll('[data-testid="request"]');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Mock Product 1');
    expect(rows[0].querySelector('td.warn')?.textContent).toContain('6');
    expect(rows[1].querySelector('td.warn')).toBeNull();
    expect(rows[0].querySelector('[data-testid="approve"]')).not.toBeNull();
  });

  it('approves a request and reloads', () => {
    const { ctrl, f, el, cmp } = open([req()]);
    cmp.approve(req());
    const call = ctrl.expectOne((r) => r.url.endsWith('/samples/requests/s1/decision'));
    expect(call.request.body).toEqual({ approve: true, reason: null });
    call.flush(req({ status: 'approved' }));
    ctrl.expectOne((r) => r.url.endsWith('/samples/requests') && r.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('will not reject without a reason, then sends the reason', () => {
    const { ctrl, f, cmp } = open([req()]);
    cmp.askReject(req());
    cmp.reject(); f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/decision'));
    expect(document.querySelector('[data-testid="reject-error"]')).not.toBeNull();
    cmp.reason = 'Not enough stock';
    cmp.reject();
    const call = ctrl.expectOne((r) => r.url.endsWith('/samples/requests/s1/decision'));
    expect(call.request.body).toEqual({ approve: false, reason: 'Not enough stock' });
    call.flush(req({ status: 'rejected' }));
    ctrl.expectOne((r) => r.method === 'GET');
  });

  it('shows the reason on a rejected request, without buttons', () => {
    const { ctrl, f, el, cmp } = open([req()]);
    cmp.setStatus('rejected');
    ctrl.expectOne((r) => r.url.endsWith('/samples/requests') && r.params.get('status') === 'rejected').flush({ items: [req({ status: 'rejected', rejectReason: 'Out of stock' })], total: 1 });
    f.detectChanges();
    expect(q(el, 'why')?.textContent).toContain('Out of stock');
    expect(q(el, 'approve')).toBeNull();
  });

  it('shows the server message when a decision is refused', () => {
    const { ctrl, f, el, cmp } = open([req()]);
    cmp.approve(req());
    ctrl.expectOne((r) => r.url.endsWith('/decision')).flush({ error: 'This request is already decided.' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((r) => r.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')?.textContent).toContain('already decided');
  });
});
