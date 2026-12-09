import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Product } from '../../../core/catalog/catalog.api';
import { CartService } from '../../../core/orders/cart.service';
import { OrderPlan, PlannedOrder } from '../../../core/orders/orders.api';
import { Shop, validateCartName } from './shop';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1', code: 'P1', lineId: 'l1', nameEn: 'Panadol', nameAr: 'بانادول', dose: '500 mg', pack: null, pharmacyPrice: 200, publicPrice: 240,
  productDiscountPct: 10, descriptionEn: null, descriptionAr: null, useEn: null, useAr: null, howToEn: null, howToAr: null, storageEn: null, storageAr: null,
  availabilityOverride: 'auto', active: true, preOrder: false, availableStock: null, ...over,
});

const planned = (status: 'requested' | 'preorder', net: number, productId = 'p1'): PlannedOrder => ({
  status,
  price: {
    lines: [{ productId, code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', qty: 1, unitPrice: 200, productDiscountPct: 10, unitNetPrice: 180, lineGross: 200, lineNet: 180 }],
    gross: 200, productDiscount: 20, subtotal: 180, cashDiscountPct: 2, cashDiscount: 3.6, pointsUsed: 0, pointsValue: 0, net, canAskSpecialDiscount: false,
  },
});
const plan = (main: PlannedOrder | null, preOrder: PlannedOrder | null = null): OrderPlan => ({ main, preOrder });

type Cmp = {
  add(p: Product): void; setQty(id: string, q: number): void; remove(id: string): void; place(): void; saveCart(): void;
  loadSaved(c: unknown): void; deleteCart(c: unknown): void; changed(): void;
  payment: string; points: number; note: string; saveName: string;
  placed(): { orderNo: number }[] | null; notice(): { severity: string; text: string } | null; saveError(): string | null; quoteError(): string | null;
};

function open(items: Product[] = [product()], saved: unknown[] = []) {
  localStorage.clear();
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Shop);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.includes('/catalog/products')).flush({ items, total: items.length });
  ctrl.expectOne((r) => r.url.includes('/master/product-lines')).flush([{ id: 'l1', code: 'c', nameEn: 'Cardio', nameAr: 'قلب', active: true, parentId: null, kind: null, sortOrder: 1 }]);
  ctrl.expectOne((r) => r.url.includes('/saved-carts')).flush(saved);
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp, cart: TestBed.inject(CartService) };
}

const quoteReq = (c: HttpTestingController): TestRequest => c.expectOne((r) => r.url.endsWith('/orders/quote'));
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe('validateCartName', () => {
  it('needs a name of at most 80 characters', () => {
    expect(validateCartName('  ')).toBe('cart.err.nameRequired');
    expect(validateCartName('x'.repeat(81))).toBe('cart.err.nameLong');
    expect(validateCartName(' Monthly ')).toBeNull();
  });
});

describe('Shop', () => {
  it('lists the catalog with the discount and the stock tag', () => {
    const { el } = open([product(), product({ id: 'p2', code: 'P2', nameEn: 'Augmentin', productDiscountPct: 0, preOrder: true })]);
    const cards = el.querySelectorAll('[data-testid="product"]');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Panadol');
    expect(cards[0].querySelector('[data-testid="discount"]')?.textContent).toContain('10%');
    expect(cards[1].querySelector('[data-testid="discount"]')).toBeNull();
    expect(cards[1].textContent).toContain('shop.preOrder');
  });

  it('adds to the cart and asks the server for the price, sending only ids, quantities and choices', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.add(product());
    f.detectChanges();
    const req = quoteReq(ctrl);
    expect(req.request.body).toEqual({ paymentMethod: 'cash', lines: [{ productId: 'p1', qty: 1 }], pointsToUse: 0, note: null });
    req.flush(plan(planned('requested', 176.4)));
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="cart-line"]').length).toBe(1);
    expect(q(el, 'net')?.textContent).toContain('176.40');
    expect(q(el, 'unit-net')?.textContent).toContain('180.00');
    expect(q(el, 'split-note')).toBeNull();
  });

  it('asks again when the quantity, the payment or the points change, and not at all for an empty cart', () => {
    const { ctrl, f, cmp, cart } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    cmp.setQty('p1', 3);
    expect(quoteReq(ctrl).request.body.lines).toEqual([{ productId: 'p1', qty: 3 }]);
    cmp.payment = 'credit';
    cmp.changed();
    expect(quoteReq(ctrl).request.body.paymentMethod).toBe('credit');
    cmp.points = 50;
    cmp.changed();
    const last = quoteReq(ctrl);
    expect(last.request.body.pointsToUse).toBe(50);
    cmp.remove('p1');
    f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/orders/quote'));
    expect(cart.count()).toBe(0);
    expect(f.nativeElement.querySelector('[data-testid="cart-empty"]')).not.toBeNull();
  });

  it('a slow older quote never replaces a newer one', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.add(product());
    const slow = quoteReq(ctrl);
    cmp.setQty('p1', 2);
    const fresh = quoteReq(ctrl);
    fresh.flush(plan(planned('requested', 352.8)));
    f.detectChanges();
    expect(slow.cancelled).toBe(true);
    expect(q(el, 'net')?.textContent).toContain('352.80');
  });

  it('shows the in-stock order and the pre-order separately with a note about the split', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 100), planned('preorder', 50)));
    f.detectChanges();
    expect(q(el, 'split-note')).not.toBeNull();
    expect(q(el, 'sum-requested')?.textContent).toContain('100.00');
    expect(q(el, 'sum-preorder')?.textContent).toContain('50.00');
  });

  it('shows the server message when the price cannot be worked out, and recovers on the next change', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.add(product());
    quoteReq(ctrl).flush({ error: 'The pharmacy does not have enough points' }, { status: 400, statusText: 'Bad Request' });
    f.detectChanges();
    expect(q(el, 'quote-error')?.textContent).toContain('not have enough points');
    expect((q(el, 'place') as HTMLElement).querySelector('button')?.disabled).toBe(true);
    cmp.points = 0;
    cmp.changed();
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    f.detectChanges();
    expect(q(el, 'quote-error')).toBeNull();
    expect(q(el, 'net')).not.toBeNull();
  });

  it('places the order, shows the numbers and empties the cart', () => {
    const { ctrl, f, el, cmp, cart } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    cmp.note = ' Leave at the door ';
    cmp.place();
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/orders'));
    expect(req.request.body.lines).toEqual([{ productId: 'p1', qty: 1 }]);
    expect(req.request.body.note).toBe('Leave at the door');
    expect(req.request.body.clientOrderId).toMatch(/^[0-9a-f-]{36}$/);
    req.flush([{ id: 'o1', orderNo: 1042, status: 'requested', net: 176.4 }]);
    f.detectChanges();
    expect(cart.count()).toBe(0);
    expect(q(el, 'placed')?.textContent).toContain('#1042');
  });

  it('a retry after a failure sends the same order id, and a changed cart gets a new one', () => {
    const { ctrl, cmp } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    cmp.place();
    const first = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/orders'));
    const id = first.request.body.clientOrderId;
    first.flush({ error: 'x' }, { status: 500, statusText: 'err' });
    expect(cmp.notice()?.severity).toBe('error');
    cmp.place();
    const retry = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/orders'));
    expect(retry.request.body.clientOrderId).toBe(id);
    retry.flush({ error: 'x' }, { status: 500, statusText: 'err' });
    cmp.setQty('p1', 2);
    quoteReq(ctrl).flush(plan(planned('requested', 352.8)));
    cmp.place();
    expect(ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/orders')).request.body.clientOrderId).not.toBe(id);
  });

  it('does not place twice while a request is running', () => {
    const { ctrl, cmp } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    cmp.place();
    cmp.place();
    expect(ctrl.match((r) => r.method === 'POST' && r.url.endsWith('/orders')).length).toBe(1);
  });

  it('keeps the cart between visits', () => {
    const { ctrl, cmp, cart } = open();
    cmp.add(product());
    quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
    expect(JSON.parse(localStorage.getItem('axil.cart')!)).toEqual([{ productId: 'p1', code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', qty: 1 }]);
    expect(cart.lines()).toEqual([{ productId: 'p1', qty: 1 }]);
  });

  describe('saved carts', () => {
    const saved = { id: 'c1', name: 'Monthly', lines: [{ productId: 'p1', qty: 2 }], updatedAt: '2026-12-01T00:00:00Z' };

    it('lists saved carts and loads one into the cart, naming that some products were left out', () => {
      const { ctrl, f, el, cmp, cart } = open([product()], [saved]);
      expect(el.querySelectorAll('[data-testid="saved-cart"]').length).toBe(1);
      cmp.loadSaved(saved);
      ctrl.expectOne((r) => r.url.endsWith('/saved-carts/c1')).flush({
        id: 'c1', name: 'Monthly', unavailable: ['gone'],
        lines: [{ productId: 'p1', qty: 2, code: 'P1', nameEn: 'Panadol', nameAr: 'بانادول', unitPrice: 200, unitNetPrice: 180, preOrder: false }],
      });
      quoteReq(ctrl).flush(plan(planned('requested', 352.8)));
      f.detectChanges();
      expect(cart.items()[0].qty).toBe(2);
      expect(cmp.notice()?.severity).toBe('warn');
    });

    it('refuses an empty name and saves a named cart with only ids and quantities', () => {
      const { ctrl, cmp } = open();
      cmp.add(product());
      quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
      cmp.saveName = '  ';
      cmp.saveCart();
      expect(cmp.saveError()).toBe('cart.err.nameRequired');
      ctrl.expectNone((r) => r.method === 'POST' && r.url.endsWith('/saved-carts'));
      cmp.saveName = ' Weekly ';
      cmp.saveCart();
      const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/saved-carts'));
      expect(req.request.body).toEqual({ name: 'Weekly', lines: [{ productId: 'p1', qty: 1 }] });
      req.flush({ id: 'c2', name: 'Weekly', lines: [], unavailable: [] });
      ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/saved-carts')).flush([]);
      expect(cmp.notice()?.severity).toBe('success');
    });

    it('says when the name is already used and can delete a saved cart', () => {
      const { ctrl, cmp } = open([product()], [saved]);
      cmp.add(product());
      quoteReq(ctrl).flush(plan(planned('requested', 176.4)));
      cmp.saveName = 'monthly';
      cmp.saveCart();
      ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/saved-carts')).flush({ error: 'dup' }, { status: 409, statusText: 'Conflict' });
      expect(cmp.saveError()).toBe('cart.err.duplicateName');
      cmp.deleteCart(saved);
      ctrl.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/saved-carts/c1')).flush(null);
      ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/saved-carts')).flush([]);
    });
  });

  it('shows an error when the catalog cannot be loaded', () => {
    localStorage.clear();
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Shop);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.includes('/catalog/products')).flush('x', { status: 500, statusText: 'err' });
    ctrl.expectOne((r) => r.url.includes('/master/product-lines')).flush([]);
    ctrl.expectOne((r) => r.url.includes('/saved-carts')).flush([]);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-testid="load-error"]')).not.toBeNull();
    expect(HttpErrorResponse).toBeDefined();
  });
});
