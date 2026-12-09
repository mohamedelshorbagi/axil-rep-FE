import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { CartService } from '../../../core/orders/cart.service';
import { CartView, Order, OrderSummary, TimelineEntry, canCancel } from '../../../core/orders/orders.api';
import { MyOrders, statusSeverity, validateReason } from './my-orders';

const summary = (over: Partial<OrderSummary> = {}): OrderSummary => ({
  id: 'o1', orderNo: 17, status: 'requested', paymentMethod: 'cash', net: 352.8, createdAt: '2026-12-05T10:00:00Z', parentOrderId: null, placedByRep: false, lineCount: 1, ...over,
});

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', orderNo: 17, pharmacyId: 'ph', status: 'requested', paymentMethod: 'cash', note: null, parentOrderId: null, gross: 400, productDiscount: 40, cashDiscountPct: 2,
  cashDiscount: 7.2, specialDiscount: 0, pointsUsed: 0, pointsValue: 0, net: 352.8, createdAt: '2026-12-05T10:00:00Z',
  lines: [{ productId: 'p1', code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', qtyRequested: 2, qtyAccepted: null, unitPrice: 200, productDiscountPct: 10, unitNetPrice: 180 }], ...over,
});

const steps: TimelineEntry[] = [
  { fromStatus: null, toStatus: 'requested', at: '2026-12-05T10:00:00Z', byPharmacy: true, reason: null },
  { fromStatus: 'requested', toStatus: 'accepted', at: '2026-12-05T11:00:00Z', byPharmacy: false, reason: null },
];

type Cmp = {
  toggle(o: OrderSummary): void; startCancel(): void; confirmCancel(o: OrderSummary): void; again(o: OrderSummary): void; reload(): void;
  reason: string; status: string | null;
  notice(): { severity: string; text: string; goShop?: boolean } | null; reasonError(): string | null; cancelling(): boolean;
};

function open(list: OrderSummary[] = [summary()]) {
  localStorage.clear();
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(MyOrders);
  f.detectChanges();
  ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/orders') && r.params.get('take') === '10').flush({ items: list, total: list.length });
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Cmp;
  const el = f.nativeElement as HTMLElement;
  const showDetail = (o = list[0], ord: Order = order({ id: o.id, status: o.status }), tl: TimelineEntry[] = steps) => {
    cmp.toggle(o);
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith(`/orders/${o.id}`)).flush(ord);
    ctrl.expectOne((r) => r.url.endsWith(`/orders/${o.id}/timeline`)).flush(tl);
    f.detectChanges();
  };
  return { ctrl, f, el, cmp, showDetail, cart: TestBed.inject(CartService) };
}

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe('helpers', () => {
  it('lets a pharmacy cancel only before acceptance', () => {
    for (const s of ['preorder', 'requested', 'awaiting']) expect(canCancel(s)).toBe(true);
    for (const s of ['accepted', 'preparing', 'ontheway', 'delivered', 'cancelled', 'rejected']) expect(canCancel(s)).toBe(false);
  });

  it('colours statuses and limits the reason to 500 characters', () => {
    expect(statusSeverity('delivered')).toBe('success');
    expect(statusSeverity('cancelled')).toBe('danger');
    expect(statusSeverity('awaiting')).toBe('warn');
    expect(statusSeverity('ontheway')).toBe('info');
    expect(validateReason('x'.repeat(500))).toBeNull();
    expect(validateReason(' ' + 'x'.repeat(501))).toBe('orders.err.reasonLong');
  });
});

describe('MyOrders', () => {
  it('lists the orders with number, status and amount, and says so when there are none', () => {
    const { el } = open([summary(), summary({ id: 'o2', orderNo: 18, status: 'delivered' })]);
    expect(el.querySelectorAll('[data-testid="order"]').length).toBe(2);
    expect(q(el, 'order-no')?.textContent).toContain('#17');
    expect(q(el, 'empty')).toBeNull();
    TestBed.resetTestingModule();
    const none = open([]);
    expect(q(none.el, 'empty')).not.toBeNull();
  });

  it('asks the server for a status filter and starts again from the first page', () => {
    const { ctrl, cmp } = open();
    cmp.status = 'delivered';
    cmp.reload();
    const r = ctrl.expectOne((x) => x.url.endsWith('/orders') && x.params.get('status') === 'delivered');
    expect(r.request.params.get('skip')).toBe('0');
    r.flush({ items: [], total: 0 });
  });

  it('shows the lines, the price summary and the timeline exactly as the server sent them', () => {
    const { el, showDetail } = open();
    showDetail();
    expect(el.querySelectorAll('[data-testid="detail-line"]').length).toBe(1);
    expect(el.querySelector('.sum .net td')?.textContent).toContain('352.80');
    const items = el.querySelectorAll('[data-testid="step"]');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('orders.byYou');
    expect(items[1].textContent).toContain('orders.byTeam');
  });

  it('offers cancel only while the order is pre-order, requested or awaiting', () => {
    for (const s of ['preorder', 'requested', 'awaiting']) {
      const { el, showDetail } = open([summary({ status: s })]);
      showDetail();
      expect(q(el, 'cancel')).not.toBeNull();
      TestBed.resetTestingModule();
    }
    for (const s of ['accepted', 'preparing', 'ontheway', 'delivered', 'cancelled', 'rejected']) {
      const { el, showDetail } = open([summary({ status: s })]);
      showDetail();
      expect(q(el, 'cancel')).toBeNull();
      expect(q(el, 'again')).not.toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('cancels with a trimmed reason, then shows the new status and history', () => {
    const { ctrl, f, cmp, showDetail } = open();
    showDetail();
    cmp.startCancel();
    cmp.reason = '  by mistake ';
    cmp.confirmCancel(summary());
    const r = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/orders/o1/cancel'));
    expect(r.request.body).toEqual({ reason: 'by mistake' });
    r.flush(order({ status: 'cancelled' }));
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders') && x.params.has('take')).flush({ items: [summary({ status: 'cancelled' })], total: 1 });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders/o1')).flush(order({ status: 'cancelled' }));
    ctrl.expectOne((x) => x.url.endsWith('/orders/o1/timeline')).flush([...steps, { fromStatus: 'requested', toStatus: 'cancelled', at: '2026-12-05T12:00:00Z', byPharmacy: true, reason: 'by mistake' }]);
    f.detectChanges();
    expect(cmp.notice()?.severity).toBe('success');
    expect((f.nativeElement as HTMLElement).querySelectorAll('[data-testid="step"]').length).toBe(3);
    expect(q(f.nativeElement, 'cancel')).toBeNull();
  });

  it('sends no reason when none is typed and refuses one that is too long', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.startCancel();
    cmp.reason = 'x'.repeat(501);
    cmp.confirmCancel(summary());
    expect(cmp.reasonError()).toBe('orders.err.reasonLong');
    ctrl.expectNone((x) => x.url.endsWith('/cancel'));
    cmp.reason = '   ';
    cmp.confirmCancel(summary());
    expect(ctrl.expectOne((x) => x.url.endsWith('/cancel')).request.body).toEqual({ reason: null });
  });

  it('does not send a second cancel while the first is running', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.startCancel();
    cmp.confirmCancel(summary());
    cmp.confirmCancel(summary());
    expect(ctrl.match((x) => x.url.endsWith('/cancel')).length).toBe(1);
  });

  it('explains a conflict and reloads the real status when the order moved first', () => {
    const { ctrl, f, cmp, showDetail } = open();
    showDetail();
    cmp.startCancel();
    cmp.confirmCancel(summary());
    ctrl.expectOne((x) => x.url.endsWith('/cancel')).flush({ message: 'x' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders') && x.params.has('take')).flush({ items: [summary({ status: 'accepted' })], total: 1 });
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders/o1')).flush(order({ status: 'accepted' }));
    ctrl.expectOne((x) => x.url.endsWith('/orders/o1/timeline')).flush(steps);
    f.detectChanges();
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'orders.err.conflict' });
    expect(cmp.cancelling()).toBe(false);
    expect(q(f.nativeElement, 'cancel')).toBeNull();
  });

  it('shows a general error for any other failure and keeps the cancel box open', () => {
    const { ctrl, cmp, showDetail } = open();
    showDetail();
    cmp.startCancel();
    cmp.confirmCancel(summary());
    ctrl.expectOne((x) => x.url.endsWith('/cancel')).error(new ProgressEvent('x'), { status: 0 } as unknown as HttpErrorResponse);
    expect(cmp.notice()?.text).toBe('orders.err.failed');
    expect(cmp.cancelling()).toBe(true);
  });

  it('ignores a detail answer that arrives after the order was closed', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.toggle(summary());
    const get = ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/orders/o1'));
    const tl = ctrl.expectOne((x) => x.url.endsWith('/orders/o1/timeline'));
    cmp.toggle(summary());
    get.flush(order());
    tl.flush(steps);
    f.detectChanges();
    expect(q(el, 'detail')).toBeNull();
  });

  it('puts the same products in the cart and opens the shop', () => {
    const { ctrl, cmp, cart } = open();
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    cmp.again(summary());
    const body: CartView = { id: null, name: null, unavailable: [], lines: [{ productId: 'p1', qty: 2, code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', unitPrice: 200, unitNetPrice: 180, preOrder: false }] };
    ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/orders/o1/reorder')).flush(body);
    expect(cart.lines()).toEqual([{ productId: 'p1', qty: 2 }]);
    expect(nav).toHaveBeenCalledWith('/shop');
  });

  it('warns and stays here when some products can no longer be ordered, and says so when none can', () => {
    const { ctrl, cmp, cart } = open();
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    cmp.again(summary());
    ctrl.expectOne((x) => x.url.endsWith('/reorder')).flush({
      id: null, name: null, unavailable: ['p2'], lines: [{ productId: 'p1', qty: 1, code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', unitPrice: 200, unitNetPrice: 180, preOrder: false }],
    });
    expect(cmp.notice()).toEqual({ severity: 'warn', text: 'orders.againUnavailable', goShop: true });
    expect(cart.count()).toBe(1);
    expect(nav).not.toHaveBeenCalled();

    cart.clear();
    cmp.again(summary());
    ctrl.expectOne((x) => x.url.endsWith('/reorder')).flush({ id: null, name: null, unavailable: ['p1'], lines: [] });
    expect(cmp.notice()?.text).toBe('orders.againEmpty');
    expect(cart.count()).toBe(0);
  });
});
