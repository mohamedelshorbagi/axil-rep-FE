import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { DraftReturnLine, ReturnView, replacementChoices, toInputs, validateRejection, validateReplacements, validateReturn } from '../../core/returns/returns.api';
import { MyReturns } from './my-returns/my-returns';
import { ReturnsDesk } from './returns-desk/returns-desk';

const line = (over: Partial<DraftReturnLine> = {}): DraftReturnLine => ({ productId: 'p1', code: 'A', name: 'A', quantity: 3, expiryDate: '2026-11-30', batchNo: 'B1', ...over });
const view = (status = 'submitted'): ReturnView => ({
  id: 'r1', returnNo: 5, pharmacyId: 'ph', pharmacyName: 'Al Amal', pharmacyAreaId: null, orderId: null, status, note: null, createdAt: '2026-12-06T10:00:00Z', decidedBy: null, decidedAt: null, rejectReason: null,
  replacementOrderId: null, receivedAt: null, lines: [
    { id: 'l1', productId: 'p1', productCode: 'A', productNameEn: 'Alpha', productNameAr: 'ألفا', quantity: 4, expiryDate: '2026-11-30', batchNo: 'B1', replacementProductId: null, replacementQuantity: null, receivedCondition: null, receivedQuantity: null },
    { id: 'l2', productId: 'p2', productCode: 'B', productNameEn: 'Beta', productNameAr: 'بيتا', quantity: 2, expiryDate: '2026-12-15', batchNo: null, replacementProductId: null, replacementQuantity: null, receivedCondition: null, receivedQuantity: null }],
});
const summary = { id: 'r1', returnNo: 5, pharmacyId: 'ph', pharmacyName: 'Al Amal', status: 'submitted', createdAt: '2026-12-06T10:00:00Z', lineCount: 2 };
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('return helpers', () => {
  it('checks the return form', () => {
    expect(validateReturn([], '')).toBe('returns.err.none');
    expect(validateReturn([line({ quantity: null })], '')).toBe('returns.err.qty');
    expect(validateReturn([line({ quantity: 0 })], '')).toBe('returns.err.qty');
    expect(validateReturn([line({ quantity: 1.5 })], '')).toBe('returns.err.qty');
    expect(validateReturn([line({ expiryDate: '' })], '')).toBe('returns.err.expiry');
    expect(validateReturn([line(), line({ batchNo: ' b1 ' })], '')).toBe('returns.err.dup');
    expect(validateReturn([line(), line({ batchNo: 'B2' })], '')).toBeNull();
    expect(validateReturn([line()], 'x'.repeat(501))).toBe('returns.err.noteLong');
  });
  it('sends an empty batch as null', () => {
    expect(toInputs([line({ batchNo: '  ' })])[0]).toEqual({ productId: 'p1', quantity: 3, expiryDate: '2026-11-30', batchNo: null });
  });
  it('sends only the replacement quantities that differ from the returned quantity', () => {
    const v = view();
    expect(replacementChoices(v, { l1: 4, l2: 2 })).toEqual([]);
    expect(replacementChoices(v, { l1: 4, l2: 0 })).toEqual([{ lineId: 'l2', quantity: 0 }]);
    expect(validateReplacements(v, { l1: -1 })).toBe('returns.err.replacement');
    expect(validateReplacements(v, { l1: 0, l2: 5 })).toBeNull();
  });
  it('needs a reason to reject', () => {
    expect(validateRejection(' ')).toBe('returns.err.reason');
    expect(validateRejection('x'.repeat(501))).toBe('returns.err.reasonLong');
    expect(validateRejection('not ours')).toBeNull();
  });
});

describe('MyReturns', () => {
  it('finds a product, builds a line and sends the request', () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MyReturns);
    f.detectChanges();
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/returns')).flush({ items: [summary], total: 1 });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(q(el, 'no')?.textContent).toContain('5');
    const cmp = f.componentInstance as unknown as { toggleNew(): void; search: string; find(): void; add(p: unknown): void; lines(): DraftReturnLine[]; send(): void };
    cmp.toggleNew();
    cmp.search = 'al'; cmp.find();
    ctrl.expectOne((r) => r.url.endsWith('/catalog/products') && r.params.get('search') === 'al').flush({ items: [{ id: 'p1', code: 'A', nameEn: 'Alpha', nameAr: 'ألفا' }], total: 1 });
    cmp.add({ id: 'p1', code: 'A', nameEn: 'Alpha', nameAr: 'ألفا' });
    cmp.send();                                    // no quantity yet
    ctrl.expectNone((r) => r.method === 'POST');
    const l = cmp.lines()[0]; l.quantity = 3; l.expiryDate = '2026-11-30';
    cmp.send();
    const post = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/returns'));
    expect(post.request.body).toEqual({ note: null, lines: [{ productId: 'p1', quantity: 3, expiryDate: '2026-11-30', batchNo: null }] });
    post.flush(view());
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/returns')).flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });
});

describe('ReturnsDesk', () => {
  type Cmp = { toggle(r: unknown): void; approve(d: ReturnView): void; askReject(): void; reason: string; reject(): void; repl: Record<string, number | null> };
  function open() {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(ReturnsDesk);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/desk/returns') && r.params.get('status') === 'submitted').flush({ items: [summary], total: 1 });
    f.detectChanges();
    const cmp = f.componentInstance as unknown as Cmp;
    cmp.toggle(summary);
    ctrl.expectOne((r) => r.url.endsWith('/desk/returns/r1')).flush(view());
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp };
  }

  it('shows the lines with replacement quantities that start at the returned quantity', async () => {
    const { f, el } = open();
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="line"]').length).toBe(2);
    expect((q(el, 'repl-l1') as HTMLInputElement).value).toBe('4');
    expect(q(el, 'approve')).not.toBeNull();
  });

  it('approves with the changed replacement only', () => {
    const { ctrl, cmp } = open();
    cmp.repl['l2'] = 0;
    cmp.approve(view());
    const post = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/desk/returns/r1/decision'));
    expect(post.request.body).toEqual({ approve: true, replacements: [{ lineId: 'l2', quantity: 0 }] });
    post.flush(view('approved'));
    ctrl.expectOne((r) => r.url.endsWith('/desk/returns') && r.method === 'GET').flush({ items: [], total: 0 });
  });

  it('will not reject without a reason, then rejects and shows a server refusal', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.askReject(); cmp.reason = ' '; cmp.reject();
    ctrl.expectNone((r) => r.method === 'POST');
    cmp.reason = 'not our product'; cmp.reject();
    const post = ctrl.expectOne((r) => r.method === 'POST');
    expect(post.request.body).toEqual({ approve: false, reason: 'not our product' });
    post.flush({ error: 'That return was already decided.' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((r) => r.url.endsWith('/desk/returns') && r.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')?.textContent).toContain('already decided');
  });
});
