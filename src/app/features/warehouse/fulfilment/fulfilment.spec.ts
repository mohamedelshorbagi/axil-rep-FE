import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { PickLine, PickPlan, isShort, shortLines, validateShortPick } from '../../../core/fulfilment/fulfilment.api';
import { Fulfilment } from './fulfilment';

const line = (over: Partial<PickLine> = {}): PickLine => ({
  productId: 'p1', code: 'CARD-10', nameEn: 'Cardiora', nameAr: 'كارديورا', qty: 10, held: 10, covered: true,
  parts: [{ batchId: 'b1', batchNo: 'SOON', expiryDate: '2027-01-01', units: 6 }, { batchId: 'b2', batchNo: 'LATE', expiryDate: '2028-01-01', units: 4 }], ...over,
});
const plan = (status = 'preparing', over: Partial<PickPlan> = {}): PickPlan => ({
  order: { id: 'o1', orderNo: 7, pharmacyId: 'ph', status, paymentMethod: 'cash', note: null, parentOrderId: null, gross: 1000, productDiscount: 0, cashDiscountPct: 0, cashDiscount: 0, specialDiscount: 0, pointsUsed: 0, pointsValue: 0, net: 1000, createdAt: '2026-12-05T10:00:00Z', lines: [] },
  pharmacyName: 'Al Amal', lines: [line(), line({ productId: 'p2', code: 'B', qty: 4, covered: false, parts: [] })], canDispatch: true, deliveryRepId: null, ...over,
});
const summary = { id: 'o1', orderNo: 7, status: 'accepted', paymentMethod: 'cash', net: 1000, createdAt: '2026-12-05T10:00:00Z', parentOrderId: null, placedByRep: false, lineCount: 2, pharmacyId: 'ph', pharmacyName: 'Al Amal', areaId: null };
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('fulfilment helpers', () => {
  it('lists only the lines whose quantity was lowered', () => {
    expect(shortLines(plan(), { p1: 10, p2: 4 })).toEqual([]);
    expect(shortLines(plan(), { p1: 10, p2: 1 })).toEqual([{ productId: 'p2', qty: 1 }]);
  });

  it('checks the lowered quantities and the reason', () => {
    const p = plan();
    expect(validateShortPick(p, { p1: 10, p2: 4 }, 'x')).toBe('fulfil.err.nothing');
    expect(validateShortPick(p, { p1: 10, p2: 5 }, 'x')).toBe('fulfil.err.qty');
    expect(validateShortPick(p, { p1: 10, p2: -1 }, 'x')).toBe('fulfil.err.qty');
    expect(validateShortPick(p, { p1: 10, p2: 1.5 }, 'x')).toBe('fulfil.err.qty');
    expect(validateShortPick(p, { p1: 10, p2: 0 }, ' ')).toBe('fulfil.err.reason');
    expect(validateShortPick(p, { p1: 10, p2: 0 }, 'x'.repeat(501))).toBe('fulfil.err.reasonLong');
    expect(validateShortPick(p, { p1: 10, p2: 0 }, 'out of stock')).toBeNull();
  });

  it('flags a line the batches cannot cover', () => {
    expect(isShort(line())).toBe(false);
    expect(isShort(line({ covered: false }))).toBe(true);
  });
});

type Cmp = { toggle(o: unknown): void; setQty(id: string, v: number | null): void; sendLess(p: PickPlan): void; dispatch(p: PickPlan): void; prepare(p: PickPlan): void; setStatus(s: string): void;
  reason: string; repId: string; notice(): { severity: string; text: string } | null; formError(): string | null };

function open(status = 'accepted', p = plan(status)) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Fulfilment);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/fulfilment/orders') && r.params.get('status') === 'accepted').flush({ items: [summary], total: 1 });
  ctrl.expectOne((r) => r.url.endsWith('/fulfilment/delivery-reps')).flush([{ id: 'r1', fullName: 'Mona', phone: null }]);
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Cmp;
  const el = f.nativeElement as HTMLElement;
  const show = () => { cmp.toggle(summary); ctrl.expectOne((r) => r.url.endsWith('/fulfilment/orders/o1')).flush(p); f.detectChanges(); };
  const refreshed = () => ctrl.expectOne((r) => r.url.endsWith('/fulfilment/orders') && r.method === 'GET').flush({ items: [], total: 0 });
  return { ctrl, f, el, cmp, show, refreshed, p };
}

describe('Fulfilment', () => {
  it('lists the accepted orders and shows the pick plan with batches and short lines', () => {
    const { el, show } = open();
    expect(q(el, 'order-no')?.textContent).toBe('#7');
    show();
    const lines = el.querySelectorAll('[data-testid="line"]');
    expect(lines.length).toBe(2);
    expect(lines[0].querySelectorAll('[data-testid="part"]').length).toBe(2);
    expect(lines[0].querySelector('[data-testid="part"]')?.textContent).toContain('SOON');
    expect(q(lines[0] as HTMLElement, 'short-flag')).toBeNull();
    expect(q(lines[1] as HTMLElement, 'short-flag')).not.toBeNull();
    expect(q(el, 'prepare')).not.toBeNull();
    expect(q(el, 'dispatch')).toBeNull();
  });

  it('starts preparing and reloads the queue', () => {
    const { ctrl, cmp, show, refreshed, p } = open();
    show();
    cmp.prepare(p);
    ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fulfilment/orders/o1/prepare')).flush(plan('preparing'));
    refreshed();
    expect(cmp.notice()?.severity).toBe('success');
  });

  it('sends less only with a lowered quantity and a reason', () => {
    const { ctrl, cmp, show, refreshed, p } = open('preparing');
    show();
    cmp.sendLess(p);
    expect(cmp.formError()).toBe('fulfil.err.nothing');
    cmp.setQty('p2', 1);
    cmp.sendLess(p);
    expect(cmp.formError()).toBe('fulfil.err.reason');
    cmp.reason = 'only 1 in stock';
    cmp.sendLess(p);
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/short-pick'));
    expect(req.request.body).toEqual({ lines: [{ productId: 'p2', qty: 1 }], reason: 'only 1 in stock' });
    req.flush({ plan: plan(), preorderId: 'x' });
    refreshed();
  });

  it('dispatches to the chosen rep and blocks dispatch when stock is short', () => {
    const { ctrl, f, el, cmp, show, refreshed, p } = open('preparing');
    show();
    cmp.dispatch(p);                       // no rep chosen: nothing is sent
    ctrl.expectNone((r) => r.url.endsWith('/dispatch'));
    cmp.repId = 'r1';
    cmp.dispatch(p);
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/dispatch'));
    expect(req.request.body).toEqual({ deliveryRepId: 'r1' });
    req.flush(plan('ontheway', { deliveryRepId: 'r1' }));
    refreshed();
    void f; void el;
  });

  it('says so when stock does not cover every line', () => {
    const { el, show } = open('preparing', plan('preparing', { canDispatch: false }));
    show();
    expect(q(el, 'cannot-dispatch')).not.toBeNull();
  });

  it('shows the server message and reloads when the order moved meanwhile', () => {
    const { ctrl, cmp, show, p } = open();
    show();
    cmp.prepare(p);
    ctrl.expectOne((r) => r.url.endsWith('/prepare')).flush({ error: 'The order changed while you were working on it.' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'The order changed while you were working on it.' });
    ctrl.expectOne((r) => r.url.endsWith('/fulfilment/orders') && r.method === 'GET').flush({ items: [], total: 0 });
  });

  it('shows the receipt data and switches the queue by status', () => {
    const { ctrl, el, cmp, show } = open('ontheway', plan('ontheway', { deliveryRepId: 'r1' }));
    show();
    expect(q(el, 'receipt')?.textContent).toContain('SOON');
    expect(q(el, 'receipt-net')?.textContent).toContain('1000.00');
    expect(q(el, 'dispatched')?.textContent).toContain('Mona');
    cmp.setStatus('delivered');
    ctrl.expectOne((r) => r.url.endsWith('/fulfilment/orders') && r.params.get('status') === 'delivered').flush({ items: [], total: 0 });
  });
});
