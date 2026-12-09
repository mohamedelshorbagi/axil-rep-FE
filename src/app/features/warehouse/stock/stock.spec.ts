import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import {
  StockBatch, StockLevel, daysToExpiry, expiryState, stockCsv, validateNote, validateReceive, validateUnits,
} from '../../../core/inventory/inventory.api';
import { StockMovements } from '../movements/movements';
import { Stock } from './stock';

const level = (over: Partial<StockLevel> = {}): StockLevel => ({
  productId: 'p1', code: 'CARD-10', nameEn: 'Cardiora 10', nameAr: 'كارديورا', onHand: 50, reserved: 20, available: 30, minUnits: 40, low: true, ...over,
});
const batch = (over: Partial<StockBatch> = {}): StockBatch => ({ id: 'b1', productId: 'p1', batchNo: 'B-1', expiryDate: '2099-01-01', units: 50, expired: false, ...over });
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('helpers', () => {
  it('counts days to expiry and flags expired and soon', () => {
    const today = new Date(2026, 11, 6);
    expect(daysToExpiry('2026-12-06', today)).toBe(0);
    expect(daysToExpiry('2026-12-05', today)).toBe(-1);
    expect(expiryState('2026-12-05', today)).toBe('expired');
    expect(expiryState('2026-12-06', today)).toBe('soon');
    expect(expiryState('2027-03-06', today)).toBe('soon');
    expect(expiryState('2027-03-07', today)).toBe('ok');
  });

  it('checks a receipt the way the server does', () => {
    const ok = { batchNo: 'B1', expiryDate: day(200), units: 5, note: '' };
    expect(validateReceive(ok)).toBeNull();
    expect(validateReceive({ ...ok, batchNo: ' ' })).toBe('stock.err.batch');
    expect(validateReceive({ ...ok, batchNo: 'x'.repeat(101) })).toBe('stock.err.batchLong');
    expect(validateReceive({ ...ok, expiryDate: '' })).toBe('stock.err.expiry');
    expect(validateReceive({ ...ok, expiryDate: day(-1) })).toBe('stock.err.expired');
    expect(validateReceive({ ...ok, units: 0 })).toBe('stock.err.units');
    expect(validateReceive({ ...ok, units: 1_000_001 })).toBe('stock.err.unitsMax');
    expect(validateReceive({ ...ok, note: 'x'.repeat(501) })).toBe('stock.err.noteLong');
  });

  it('allows zero only for a count and needs a note when asked', () => {
    expect(validateUnits(0, true)).toBeNull();
    expect(validateUnits(0, false)).toBe('stock.err.units');
    expect(validateUnits(1.5, true)).toBe('stock.err.units');
    expect(validateUnits(null, true)).toBe('stock.err.units');
    expect(validateNote('  ', true)).toBe('stock.err.note');
    expect(validateNote('', false)).toBeNull();
  });

  it('writes the CSV with a BOM, quoted cells and the language of the names', () => {
    const csv = stockCsv([level({ nameEn: 'Say "hi", ok' }), level({ code: 'B', minUnits: null, low: false })], ['Code', 'Product'], 'en');
    const lines = csv.replace('﻿', '').split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lines[1]).toBe('CARD-10,"Say ""hi"", ok",50,20,30,40,1');
    expect(lines[2]).toBe('B,Cardiora 10,50,20,30,,0');
    expect(stockCsv([level()], ['a'], 'ar')).toContain('كارديورا');
  });
});

type Cmp = {
  toggle(p: StockLevel): void; openReceive(p: StockLevel | null): void; openBatch(m: 'count' | 'writeoff', b: StockBatch): void; submit(): void; saveMin(p: StockLevel): void;
  units: { set(v: number | null): void }; minValue: { set(v: number | null): void }; mode(): string | null; formError(): string | null; notice(): { severity: string; text: string } | null;
  batchNo: string; expiry: string; note: string;
};

function openStock(perms: string[] = ['inventory.manage'], list: StockLevel[] = [level()]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const auth = TestBed.inject(AuthService);
  vi.spyOn(auth, 'hasPermission').mockImplementation((p: string) => perms.includes(p));
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Stock);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '20').flush({ items: list, total: list.length });
  ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '1' && r.params.get('lowOnly') === 'true').flush({ items: [], total: 3 });
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Cmp;
  const el = f.nativeElement as HTMLElement;
  const show = (batches: StockBatch[] = [batch()]) => {
    cmp.toggle(list[0]);
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock/p1/batches')).flush(batches);
    ctrl.expectOne((r) => r.url.endsWith('/inventory/movements')).flush({ items: [{ id: 1, batchId: 'b1', batchNo: 'B-1', productId: 'p1', type: 'receipt', units: 50, refType: null, refId: null, userId: null, note: 'PO 7', at: '2026-12-05T10:00:00Z' }], total: 1 });
    f.detectChanges();
  };
  const refresh = (items = list) => {
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '20').flush({ items, total: items.length });
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '1').flush({ items: [], total: 3 });
  };
  return { ctrl, f, el, cmp, show, refresh };
}

describe('Stock', () => {
  it('lists products with on hand, held and free units and flags low stock and pre-order', () => {
    const { el } = openStock(['inventory.manage'], [level(), level({ productId: 'p2', code: 'B', available: 0, low: false, onHand: 5, reserved: 5 })]);
    const rows = el.querySelectorAll('[data-testid="product"]');
    expect(rows.length).toBe(2);
    expect(q(rows[0] as HTMLElement, 'low-flag')).not.toBeNull();
    expect(q(rows[0] as HTMLElement, 'available')?.textContent).toBe('30');
    expect(q(rows[1] as HTMLElement, 'preorder-flag')).not.toBeNull();
    expect(q(el, 'card-low')?.textContent).toContain('3');
  });

  it('says so when nothing matches', () => {
    const { el } = openStock(['inventory.manage'], []);
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('shows batches with expired and expiring-soon flags', () => {
    const { el, show } = openStock();
    show([batch(), batch({ id: 'b2', batchNo: 'B-2', expiryDate: day(30) }), batch({ id: 'b3', batchNo: 'B-3', expiryDate: day(-5), expired: true }), batch({ id: 'b4', batchNo: 'B-4', expiryDate: day(-5), expired: true, units: 0 })]);
    const rows = el.querySelectorAll('[data-testid="batch"]');
    expect(rows.length).toBe(4);
    expect(q(rows[0] as HTMLElement, 'expiry-flag')).toBeNull();
    expect(q(rows[1] as HTMLElement, 'expiry-flag')?.textContent).toContain('stock.soon');
    expect(q(rows[2] as HTMLElement, 'expiry-flag')?.textContent).toContain('stock.expired');
    expect(q(rows[3] as HTMLElement, 'expiry-flag')).toBeNull();   // an empty batch has nothing to flag
    expect(q(el, 'movements')?.textContent).toContain('PO 7');
  });

  it('hides every change for a viewer', () => {
    const { el, show } = openStock(['inventory.view']);
    show();
    expect(q(el, 'receive')).toBeNull();
    expect(q(el, 'count')).toBeNull();
    expect(q(el, 'writeoff')).toBeNull();
    expect(q(el, 'min-input')).toBeNull();
    expect(q(el, 'min-view')?.textContent).toBe('40');
  });

  it('saves a new minimum level and updates the row and the low count', () => {
    const { ctrl, f, el, cmp, show, refresh } = openStock();
    show();
    cmp.minValue.set(10);
    cmp.saveMin(level());
    const req = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/inventory/stock/p1/min-level'));
    expect(req.request.body).toEqual({ minUnits: 10 });
    req.flush(level({ minUnits: 10, low: false }));
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '1').flush({ items: [], total: 2 });
    f.detectChanges();
    expect(q(el, 'low-flag')).toBeNull();
    expect(cmp.notice()?.severity).toBe('success');
    void refresh;
  });

  it('receives stock for the open product after checking the form', () => {
    const { ctrl, cmp, show, refresh } = openStock();
    show();
    cmp.openReceive(null);
    cmp.units.set(20); cmp.batchNo = 'B-9'; cmp.expiry = day(-1);
    cmp.submit();
    expect(cmp.formError()).toBe('stock.err.expired');
    cmp.expiry = day(300);
    cmp.submit();
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/inventory/receive'));
    expect(req.request.body).toEqual({ productId: 'p1', batchNo: 'B-9', expiryDate: day(300), units: 20, note: null });
    req.flush(batch({ batchNo: 'B-9', units: 20 }));
    expect(cmp.mode()).toBeNull();
    refresh();
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock/p1/batches')).flush([batch()]);
    ctrl.expectOne((r) => r.url.endsWith('/inventory/movements')).flush({ items: [], total: 0 });
    expect(cmp.notice()?.text).toBe('stock.receivedOk');
  });

  it('needs a product before receiving', () => {
    const { cmp } = openStock();
    cmp.openReceive(null);
    cmp.units.set(5); cmp.batchNo = 'B'; cmp.expiry = day(100);
    cmp.submit();
    expect(cmp.formError()).toBe('stock.err.product');
  });

  it('counts a batch with a required note and lets the count be zero', () => {
    const { ctrl, cmp, show, refresh } = openStock();
    show();
    cmp.openBatch('count', batch());
    cmp.units.set(0);
    cmp.submit();
    expect(cmp.formError()).toBe('stock.err.note');
    cmp.note = 'shelf was empty';
    cmp.submit();
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/inventory/count'));
    expect(req.request.body).toEqual({ batchId: 'b1', newUnits: 0, note: 'shelf was empty' });
    req.flush(batch({ units: 0 }));
    refresh();
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock/p1/batches')).flush([]);
    ctrl.expectOne((r) => r.url.endsWith('/inventory/movements')).flush({ items: [], total: 0 });
  });

  it('refuses to write off more than the batch holds and shows the server message when held stock blocks it', () => {
    const { ctrl, cmp, show, refresh } = openStock();
    show();
    cmp.openBatch('writeoff', batch());
    cmp.units.set(51); cmp.note = 'expired';
    cmp.submit();
    expect(cmp.formError()).toBe('stock.err.overBatch');
    cmp.units.set(40);
    cmp.submit();
    ctrl.expectOne((r) => r.url.endsWith('/inventory/write-off')).flush({ error: 'Orders hold 30 of these units.' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'Orders hold 30 of these units.' });
    refresh();
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock/p1/batches')).flush([batch()]);
    ctrl.expectOne((r) => r.url.endsWith('/inventory/movements')).flush({ items: [], total: 0 });
  });

  it('exports every matching product as CSV, page by page', () => {
    const { ctrl, f } = openStock();
    const click = vi.fn();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => (tag === 'a' ? { click, set href(_v: string) {}, set download(_v: string) {} } : Object.getPrototypeOf(document).createElement.call(document, tag))) as never);
    (f.componentInstance as unknown as { exportCsv(): void }).exportCsv();
    const many = Array.from({ length: 100 }, (_, i) => level({ productId: `x${i}`, code: `C${i}` }));
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '100' && r.params.get('skip') === '0').flush({ items: many, total: 101 });
    ctrl.expectOne((r) => r.url.endsWith('/inventory/stock') && r.params.get('take') === '100' && r.params.get('skip') === '100').flush({ items: [level()], total: 101 });
    expect(click).toHaveBeenCalledTimes(1);
  });
});

describe('StockMovements', () => {
  it('lists the movements newest first with signed units', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(StockMovements);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/inventory/movements') && r.params.get('take') === '30').flush({
      items: [
        { id: 2, batchId: 'b', batchNo: 'B-1', productId: 'p', type: 'issue', units: -6, refType: 'order', refId: 'o', userId: null, note: null, at: '2026-12-06T10:00:00Z' },
        { id: 1, batchId: 'b', batchNo: 'B-1', productId: 'p', type: 'receipt', units: 50, refType: null, refId: null, userId: null, note: 'PO 7', at: '2026-12-05T10:00:00Z' },
      ], total: 2,
    });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const rows = el.querySelectorAll('[data-testid="move"]');
    expect(rows.length).toBe(2);
    expect(q(rows[0] as HTMLElement, 'units')?.textContent).toBe('-6');
    expect(q(rows[1] as HTMLElement, 'units')?.textContent).toBe('+50');
    expect(q(rows[0] as HTMLElement, 'type')?.textContent).toBe('stock.type.issue');
  });
});
