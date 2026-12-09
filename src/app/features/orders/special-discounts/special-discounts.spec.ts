import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Order } from '../../../core/orders/orders.api';
import { SpecialDiscountDetail, SpecialDiscountQueueItem, decisionBase, discountAmount, validateDecision } from '../../../core/orders/special-discount.api';
import { SpecialDiscountCard, validateNote } from '../special-discount-card/special-discount-card';
import { SpecialDiscounts, validateRejectReason } from './special-discounts';

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', orderNo: 17, pharmacyId: 'ph', status: 'awaiting', paymentMethod: 'cash', note: null, parentOrderId: null, gross: 7200, productDiscount: 0, cashDiscountPct: 2, cashDiscount: 144,
  specialDiscount: 0, pointsUsed: 0, pointsValue: 0, net: 7056, createdAt: '2026-12-05T10:00:00Z',
  lines: [{ productId: 'a', code: 'a', nameEn: 'Item A', nameAr: 'صنف', qtyRequested: 40, qtyAccepted: null, unitPrice: 180, productDiscountPct: 0, unitNetPrice: 180 }], ...over,
} as Order);

const item = (over: Partial<SpecialDiscountQueueItem> = {}): SpecialDiscountQueueItem => ({
  orderId: 'o1', orderNo: 17, orderStatus: 'awaiting', requestStatus: 'pending', pharmacyName: 'Al Amal', areaId: null, orderNet: 7056, note: 'regular customer', requestedAt: '2026-12-05T10:00:00Z', ...over,
});

const detail = (status = 'pending', o: Order = order(), extra: object = {}): SpecialDiscountDetail => ({
  request: { id: 'r1', orderId: 'o1', status, note: 'regular customer', requestedAt: '2026-12-05T10:00:00Z', decisionKind: null, decisionValue: null, amount: null, rejectReason: null, decidedAt: null, ...extra },
  order: o, pharmacyName: 'Al Amal', areaId: null,
});

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe('helpers', () => {
  it('takes the discount from the order after the product and cash discounts', () => {
    expect(decisionBase(order())).toBe(7056);
    expect(decisionBase(order({ productDiscount: 100 }))).toBe(6956);
  });

  it('works out percent and amount decisions to two decimals', () => {
    expect(discountAmount('percent', 10, 7056)).toBe(705.6);
    expect(discountAmount('percent', 0.01, 7056)).toBe(0.71);
    expect(discountAmount('egp', 500, 7056)).toBe(500);
    expect(discountAmount('egp', null, 7056)).toBe(0);
    expect(discountAmount(null, 5, 7056)).toBe(0);
  });

  it('checks an approval the way the server does', () => {
    const o = order();
    expect(validateDecision(null, 5, o)).toBe('special.err.kind');
    expect(validateDecision('percent', null, o)).toBe('special.err.value');
    expect(validateDecision('percent', 0, o)).toBe('special.err.value');
    expect(validateDecision('egp', -1, o)).toBe('special.err.value');
    expect(validateDecision('egp', 10.005, o)).toBe('special.err.decimals');
    expect(validateDecision('percent', 100.01, o)).toBe('special.err.percent');
    expect(validateDecision('egp', 7056.01, o)).toBe('special.err.tooMuch');
    expect(validateDecision('percent', 100, order({ pointsValue: 10 }))).toBe('special.err.points');
    expect(validateDecision('percent', 10, o)).toBeNull();
    expect(validateDecision('percent', 100, o)).toBeNull();
    expect(validateDecision('egp', 7056, o)).toBeNull();
  });

  it('limits the note and requires a reason to reject', () => {
    expect(validateNote('x'.repeat(500))).toBeNull();
    expect(validateNote('x'.repeat(501))).toBe('special.err.noteLong');
    expect(validateNote('')).toBeNull();
    expect(validateRejectReason('  ')).toBe('desk.err.reasonRequired');
    expect(validateRejectReason('x'.repeat(501))).toBe('orders.err.reasonLong');
    expect(validateRejectReason('too low')).toBeNull();
  });
});

type Mgr = {
  toggle(r: SpecialDiscountQueueItem): void; start(m: 'approve' | 'reject'): void; approve(d: SpecialDiscountDetail): void; reject(d: SpecialDiscountDetail): void; reload(): void;
  kind: { set(v: string): void }; value: { set(v: number | null): void }; reason: string; status: string | null; notice(): { severity: string; text: string } | null; formError(): string | null; mode(): string | null;
};

function openManager(list: SpecialDiscountQueueItem[] = [item()]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SpecialDiscounts);
  f.detectChanges();
  const first = ctrl.expectOne((r) => r.url.endsWith('/special-discounts') && r.params.get('take') === '15');
  expect(first.request.params.get('status')).toBe('pending');
  first.flush({ items: list, total: list.length });
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Mgr;
  const el = f.nativeElement as HTMLElement;
  const show = (d: SpecialDiscountDetail = detail(), r = list[0]) => {
    cmp.toggle(r);
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith(`/special-discounts/${r.orderId}`)).flush(d);
    f.detectChanges();
  };
  const reloadList = (items = list) => ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/special-discounts') && x.params.has('take')).flush({ items, total: items.length });
  return { ctrl, f, el, cmp, show, reloadList };
}

describe('SpecialDiscounts (manager)', () => {
  it('opens on the pending queue with pharmacy, number, note and total', () => {
    const { el } = openManager();
    expect(el.querySelectorAll('[data-testid="request"]').length).toBe(1);
    expect(q(el, 'pharmacy')?.textContent).toBe('Al Amal');
    expect(q(el, 'queue-note')?.textContent).toContain('regular customer');
  });

  it('says so when nothing is waiting', () => {
    expect(q(openManager([]).el, 'empty')).not.toBeNull();
  });

  it('filters by status from the first page', () => {
    const { ctrl, cmp } = openManager();
    cmp.status = 'approved';
    cmp.reload();
    const r = ctrl.expectOne((x) => x.url.endsWith('/special-discounts') && x.params.get('status') === 'approved');
    expect(r.request.params.get('skip')).toBe('0');
    r.flush({ items: [], total: 0 });
  });

  it('shows the order and offers approve and reject only while the request waits', () => {
    const a = openManager();
    a.show();
    expect(a.el.querySelectorAll('[data-testid="line"]').length).toBe(1);
    expect(q(a.el, 'detail-net')?.textContent).toContain('7056.00');
    expect(q(a.el, 'approve')).not.toBeNull();
    expect(q(a.el, 'reject')).not.toBeNull();
    TestBed.resetTestingModule();
    const b = openManager([item({ requestStatus: 'approved' })]);
    b.show(detail('approved', order({ status: 'requested', specialDiscount: 705.6, net: 6350.4 }), { amount: 705.6 }), item({ requestStatus: 'approved' }));
    expect(q(b.el, 'approve')).toBeNull();
    expect(q(b.el, 'decided')?.textContent).toContain('705.60');
    TestBed.resetTestingModule();
    const c = openManager();
    c.show(detail('pending', order({ status: 'cancelled' })));
    expect(q(c.el, 'approve')).toBeNull();
    expect(q(c.el, 'moved')).not.toBeNull();
  });

  it('cannot approve before a value is entered, then previews the discount and the new total', () => {
    const { f, el, cmp, show } = openManager();
    show();
    cmp.start('approve');
    f.detectChanges();
    expect(q(el, 'value-hint')).not.toBeNull();
    expect((q(el, 'confirm-approve')?.querySelector('button') as HTMLButtonElement).disabled).toBe(true);
    cmp.value.set(10);
    f.detectChanges();
    expect(q(el, 'preview')?.textContent).toContain('705.60');
    expect(q(el, 'preview')?.textContent).toContain('6350.40');
    expect((q(el, 'confirm-approve')?.querySelector('button') as HTMLButtonElement).disabled).toBe(false);
    cmp.value.set(150);
    f.detectChanges();
    expect(q(el, 'form-error')).not.toBeNull();
    expect((q(el, 'confirm-approve')?.querySelector('button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('sends the kind and value and shows the decided request', () => {
    const { ctrl, f, el, cmp, show, reloadList } = openManager();
    show();
    cmp.start('approve');
    cmp.kind.set('egp');
    cmp.value.set(500);
    cmp.approve(detail());
    const post = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/special-discounts/o1/approve'));
    expect(post.request.body).toEqual({ kind: 'egp', value: 500 });
    post.flush(detail('approved', order({ status: 'requested', specialDiscount: 500, net: 6556 }), { amount: 500, decisionKind: 'egp', decisionValue: 500 }));
    reloadList();
    f.detectChanges();
    expect(cmp.notice()?.severity).toBe('success');
    expect(q(el, 'applied')?.textContent).toContain('500.00');
    expect(q(el, 'approve')).toBeNull();
  });

  it('does not send an invalid approval', () => {
    const { ctrl, cmp, show } = openManager();
    show();
    cmp.start('approve');
    cmp.value.set(null);
    cmp.approve(detail());
    cmp.value.set(200);
    cmp.approve(detail());
    expect(cmp.formError()).toBe('special.err.percent');
    ctrl.expectNone((x) => x.method === 'POST');
  });

  it('rejects only with a reason', () => {
    const { ctrl, cmp, show, reloadList } = openManager();
    show();
    cmp.start('reject');
    cmp.reason = '  ';
    cmp.reject(detail());
    expect(cmp.formError()).toBe('desk.err.reasonRequired');
    ctrl.expectNone((x) => x.method === 'POST');
    cmp.reason = ' margin too low ';
    cmp.reject(detail());
    const post = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/special-discounts/o1/reject'));
    expect(post.request.body).toEqual({ reason: 'margin too low' });
    post.flush(detail('rejected', order({ status: 'requested' }), { rejectReason: 'margin too low' }));
    reloadList([]);
    expect(cmp.notice()?.severity).toBe('success');
  });

  it('shows the request as it is now when someone decided first (409)', () => {
    const { ctrl, f, cmp, show, reloadList } = openManager();
    show();
    cmp.start('approve');
    cmp.value.set(5);
    cmp.approve(detail());
    ctrl.expectOne((x) => x.method === 'POST').flush({ message: 'x' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.notice()?.severity).toBe('error');
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/special-discounts/o1')).flush(detail('approved', order({ status: 'requested' }), { amount: 1 }));
    reloadList([]);
    f.detectChanges();
    expect(cmp.mode()).toBeNull();
  });
});

type CardCmp = { note: string; send(): void; asking: { set(v: boolean): void } };

function openCard(view: object) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SpecialDiscountCard);
  f.componentRef.setInput('orderId', 'o1');
  f.componentRef.setInput('orderStatus', 'requested');
  f.detectChanges();
  ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/orders/o1/special-discount')).flush(view);
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as CardCmp };
}

const req = (status: string, extra: object = {}) => ({ id: 'r1', orderId: 'o1', status, note: null, requestedAt: '2026-12-05T10:00:00Z', decisionKind: null, decisionValue: null, amount: null, rejectReason: null, decidedAt: null, ...extra });

describe('SpecialDiscountCard (pharmacy)', () => {
  it('shows nothing when the order is below the threshold and has no request', () => {
    expect(q(openCard({ canAsk: false, threshold: 5000, request: null }).el, 'special')).toBeNull();
  });

  it('offers to ask above the threshold and sends the trimmed note', () => {
    const { ctrl, f, el, cmp } = openCard({ canAsk: true, threshold: 5000, request: null });
    expect(q(el, 'special-ask')).not.toBeNull();
    cmp.asking.set(true);
    f.detectChanges();
    cmp.note = ' loyal ';
    cmp.send();
    const post = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/orders/o1/special-discount'));
    expect(post.request.body).toEqual({ note: 'loyal' });
    post.flush({ canAsk: false, threshold: 5000, request: req('pending', { note: 'loyal' }) });
    f.detectChanges();
    expect(q(el, 'special-status')).not.toBeNull();
    expect(q(el, 'special-pending')).not.toBeNull();
    expect(q(el, 'special-ask')).toBeNull();
  });

  it('does not send a note that is too long', () => {
    const { ctrl, f, cmp } = openCard({ canAsk: true, threshold: 5000, request: null });
    cmp.asking.set(true);
    cmp.note = 'x'.repeat(501);
    cmp.send();
    f.detectChanges();
    ctrl.expectNone((x) => x.method === 'POST');
  });

  it('shows approved with the amount and rejected with the reason', () => {
    expect(q(openCard({ canAsk: false, threshold: 5000, request: req('approved', { amount: 705.6 }) }).el, 'special-approved')?.textContent).toContain('705.60');
    TestBed.resetTestingModule();
    expect(q(openCard({ canAsk: false, threshold: 5000, request: req('rejected', { rejectReason: 'margin' }) }).el, 'special-rejected')?.textContent).toContain('margin');
  });

  it('reads the request again when someone else asked first (409)', () => {
    const { ctrl, cmp } = openCard({ canAsk: true, threshold: 5000, request: null });
    cmp.asking.set(true);
    cmp.send();
    ctrl.expectOne((x) => x.method === 'POST').flush({ message: 'x' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders/o1/special-discount')).flush({ canAsk: false, threshold: 5000, request: req('pending') });
  });
});
