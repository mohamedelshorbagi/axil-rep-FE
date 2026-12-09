import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { DeskOrder, DeskOrderSummary, deskActions } from '../../../core/orders/desk.api';
import { Order, OrderLine } from '../../../core/orders/orders.api';
import { OrderDesk, changedLines, validateEdit } from './order-desk';

const line = (id: string, asked: number, accepted: number | null = null): OrderLine => ({
  productId: id, code: id, nameEn: 'Item ' + id, nameAr: 'صنف', qtyRequested: asked, qtyAccepted: accepted, unitPrice: 200, productDiscountPct: 10, unitNetPrice: 180,
});

const summary = (over: Partial<DeskOrderSummary> = {}): DeskOrderSummary => ({
  id: 'o1', orderNo: 17, status: 'requested', paymentMethod: 'cash', net: 901.6, createdAt: '2026-12-05T10:00:00Z', parentOrderId: null, placedByRep: false,
  lineCount: 2, pharmacyId: 'ph', pharmacyName: 'Al Amal', areaId: null, ...over,
});

const deskOrder = (status = 'requested', lines = [line('a', 4), line('b', 2)], net = 901.6): DeskOrder => ({
  order: {
    id: 'o1', orderNo: 17, pharmacyId: 'ph', status, paymentMethod: 'cash', note: null, parentOrderId: null, gross: 1000, productDiscount: 80, cashDiscountPct: 2, cashDiscount: 18.4,
    specialDiscount: 0, pointsUsed: 0, pointsValue: 0, net, createdAt: '2026-12-05T10:00:00Z', lines,
  } as Order,
  pharmacyName: 'Al Amal', areaId: null,
  timeline: [{ fromStatus: null, toStatus: 'requested', at: '2026-12-05T10:00:00Z', changedBy: 'u', reason: null }],
});

type Cmp = {
  toggle(o: DeskOrderSummary): void; startMode(m: 'edit' | 'reject' | 'cancel'): void; submit(d: DeskOrder): void; accept(d: DeskOrder): void; reload(): void;
  reason: string; qty: Record<string, number>; status: string | null; orderNo: number | null;
  notice(): { severity: string; text: string } | null; formError(): string | null; mode(): string | null;
};

function open(list: DeskOrderSummary[] = [summary()]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(OrderDesk);
  f.detectChanges();
  // the screen opens on the queue: requested orders
  const first = ctrl.expectOne((r) => r.url.endsWith('/desk/orders') && r.params.get('take') === '15');
  expect(first.request.params.get('status')).toBe('requested');
  first.flush({ items: list, total: list.length });
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Cmp;
  const el = f.nativeElement as HTMLElement;
  const showDetail = (d: DeskOrder = deskOrder(), o = list[0]) => {
    cmp.toggle(o);
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith(`/desk/orders/${o.id}`)).flush(d);
    f.detectChanges();
  };
  const reloadList = (items: DeskOrderSummary[] = list) =>
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/desk/orders') && r.params.has('take')).flush({ items, total: items.length });
  return { ctrl, f, el, cmp, showDetail, reloadList };
}

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe('helpers', () => {
  it('offers each action only in the statuses the server allows it', () => {
    expect(deskActions('requested')).toEqual({ edit: true, accept: true, reject: true, cancel: true });
    expect(deskActions('awaiting')).toEqual({ edit: false, accept: false, reject: true, cancel: true });
    expect(deskActions('preorder')).toEqual({ edit: false, accept: false, reject: false, cancel: true });
    for (const s of ['accepted', 'preparing', 'ontheway', 'delivered', 'cancelled', 'rejected']) expect(deskActions(s)).toEqual({ edit: false, accept: false, reject: false, cancel: false });
  });

  it('sends only the lines whose quantity changed', () => {
    const lines = [line('a', 4), line('b', 2, 1)];
    expect(changedLines(lines, { a: 4, b: 1 })).toEqual([]);
    expect(changedLines(lines, { a: 3, b: 1 })).toEqual([{ productId: 'a', qty: 3 }]);
    expect(changedLines(lines, { a: 4, b: 2 })).toEqual([{ productId: 'b', qty: 2 }]);
  });

  it('checks a quantity change the way the server does', () => {
    const lines = [line('a', 4), line('b', 2)];
    expect(validateEdit(lines, { a: 4, b: 2 }, 'why')).toBe('desk.err.noChange');
    expect(validateEdit(lines, { a: 3, b: 2 }, '  ')).toBe('desk.err.reasonRequired');
    expect(validateEdit(lines, { a: 3, b: 2 }, 'x'.repeat(501))).toBe('orders.err.reasonLong');
    expect(validateEdit(lines, { a: 5, b: 2 }, 'why')).toBe('desk.err.qtyRange');
    expect(validateEdit(lines, { a: -1, b: 2 }, 'why')).toBe('desk.err.qtyRange');
    expect(validateEdit(lines, { a: 1.5, b: 2 }, 'why')).toBe('desk.err.qtyRange');
    expect(validateEdit(lines, { a: 0, b: 0 }, 'why')).toBe('desk.err.keepOne');
    expect(validateEdit(lines, { a: 0, b: 2 }, 'why')).toBeNull();
  });
});

describe('OrderDesk', () => {
  it('opens on the requested queue and lists pharmacy, number and amount', () => {
    const { el } = open([summary(), summary({ id: 'o2', orderNo: 18, pharmacyName: 'El Nour' })]);
    expect(el.querySelectorAll('[data-testid="order"]').length).toBe(2);
    expect(q(el, 'pharmacy')?.textContent).toBe('Al Amal');
    expect(q(el, 'empty')).toBeNull();
  });

  it('says so when the queue is empty', () => {
    const { el } = open([]);
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('filters by status and order number and starts from the first page', () => {
    const { ctrl, cmp, reloadList } = open();
    cmp.status = 'delivered';
    cmp.orderNo = 42;
    cmp.reload();
    const r = ctrl.expectOne((x) => x.url.endsWith('/desk/orders') && x.params.get('status') === 'delivered');
    expect(r.request.params.get('orderNo')).toBe('42');
    expect(r.request.params.get('skip')).toBe('0');
    r.flush({ items: [], total: 0 });
    void reloadList;
  });

  it('shows the lines with editable accepted quantities, the totals and the history for a requested order', () => {
    const { el, showDetail } = open();
    showDetail();
    expect(el.querySelectorAll('[data-testid="line"]').length).toBe(2);
    expect(q(el, 'qty-a')).not.toBeNull();
    expect(q(el, 'detail-net')?.textContent).toContain('901.60');
    expect(el.querySelectorAll('[data-testid="step"]').length).toBe(1);
    for (const id of ['edit', 'accept', 'reject', 'cancel']) expect(q(el, id)).not.toBeNull();
  });

  it('offers only what is allowed for an awaiting order and nothing for a delivered one', () => {
    const awaiting = open();
    awaiting.showDetail(deskOrder('awaiting'));
    expect(['edit', 'accept'].map((id) => q(awaiting.el, id))).toEqual([null, null]);
    expect(q(awaiting.el, 'reject')).not.toBeNull();
    expect(q(awaiting.el, 'qty-a')).toBeNull();
    TestBed.resetTestingModule();
    const done = open([summary({ status: 'delivered' })]);
    done.showDetail(deskOrder('delivered'), summary({ status: 'delivered' }));
    for (const id of ['edit', 'accept', 'reject', 'cancel']) expect(q(done.el, id)).toBeNull();
  });

  it('sends only the changed lines with a trimmed reason, then shows the recalculated order', () => {
    const { ctrl, f, el, cmp, showDetail, reloadList } = open();
    showDetail();
    cmp.startMode('edit');
    cmp.qty['a'] = 1;
    cmp.reason = '  stock is short ';
    cmp.submit(deskOrder());
    const put = ctrl.expectOne((x) => x.method === 'PUT' && x.url.endsWith('/desk/orders/o1/quantities'));
    expect(put.request.body).toEqual({ reason: 'stock is short', lines: [{ productId: 'a', qty: 1 }] });
    put.flush(deskOrder('requested', [line('a', 4, 1), line('b', 2, 2)], 372.4));
    reloadList();
    f.detectChanges();
    expect(cmp.notice()?.severity).toBe('success');
    expect(q(el, 'detail-net')?.textContent).toContain('372.40');
    expect(cmp.qty['a']).toBe(1);
    expect(cmp.mode()).toBeNull();
  });

  it('does not send an edit with no change, no reason or an impossible quantity', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.startMode('edit');
    cmp.submit(deskOrder());
    expect(cmp.formError()).toBe('desk.err.noChange');
    cmp.qty['a'] = 2;
    cmp.submit(deskOrder());
    expect(cmp.formError()).toBe('desk.err.reasonRequired');
    cmp.reason = 'x';
    cmp.qty['a'] = 9;
    cmp.submit(deskOrder());
    expect(cmp.formError()).toBe('desk.err.qtyRange');
    ctrl.expectNone((x) => x.method === 'PUT');
  });

  it('accepts the order and shows it as accepted', () => {
    const { ctrl, f, el, cmp, showDetail, reloadList } = open();
    showDetail();
    cmp.accept(deskOrder());
    ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/desk/orders/o1/accept')).flush(deskOrder('accepted', [line('a', 4, 4), line('b', 2, 2)]));
    reloadList([]);
    f.detectChanges();
    expect(cmp.notice()?.text).toBe('desk.acceptedOk');
    expect(q(el, 'accept')).toBeNull();
    expect(q(el, 'qty-a')).toBeNull();
  });

  it('does not send a second accept while the first is running', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.accept(deskOrder());
    cmp.accept(deskOrder());
    expect(ctrl.match((x) => x.url.endsWith('/accept')).length).toBe(1);
  });

  it('rejects only with a reason', () => {
    const { ctrl, cmp, showDetail, reloadList } = open();
    showDetail();
    cmp.startMode('reject');
    cmp.reason = '  ';
    cmp.submit(deskOrder());
    expect(cmp.formError()).toBe('desk.err.reasonRequired');
    ctrl.expectNone((x) => x.url.endsWith('/reject'));
    cmp.reason = ' credit limit reached ';
    cmp.submit(deskOrder());
    const r = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/reject'));
    expect(r.request.body).toEqual({ reason: 'credit limit reached' });
    r.flush(deskOrder('rejected'));
    reloadList([]);
    expect(cmp.notice()?.text).toBe('desk.rejectedOk');
  });

  it('cancels with an optional reason', () => {
    const { ctrl, cmp, showDetail, reloadList } = open();
    showDetail();
    cmp.startMode('cancel');
    cmp.reason = '';
    cmp.submit(deskOrder());
    const r = ctrl.expectOne((x) => x.url.endsWith('/cancel'));
    expect(r.request.body).toEqual({ reason: null });
    r.flush(deskOrder('cancelled'));
    reloadList([]);
  });

  it('explains a conflict and shows the order as it is now', () => {
    const { ctrl, f, el, cmp, showDetail, reloadList } = open();
    showDetail();
    cmp.accept(deskOrder());
    ctrl.expectOne((x) => x.url.endsWith('/accept')).flush({ error: 'moved' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/desk/orders/o1')).flush(deskOrder('cancelled'));
    reloadList([]);
    f.detectChanges();
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'desk.err.conflict' });
    expect(q(el, 'accept')).toBeNull();
  });

  it('shows the server message for a refused change', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.startMode('reject');
    cmp.reason = 'no';
    cmp.submit(deskOrder());
    ctrl.expectOne((x) => x.url.endsWith('/reject')).flush({ error: 'A reason is required' }, { status: 400, statusText: 'Bad Request' });
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'A reason is required' });
  });

  it('ignores a detail answer that arrives after the order was closed', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.toggle(summary());
    const get = ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/desk/orders/o1'));
    cmp.toggle(summary());
    get.flush(deskOrder());
    f.detectChanges();
    expect(q(el, 'detail')).toBeNull();
  });
});
