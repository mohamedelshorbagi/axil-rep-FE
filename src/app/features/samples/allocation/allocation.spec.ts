import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Allocation } from '../../../core/district/district.api';
import { SampleAllocation } from './allocation';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const alloc = (): Allocation => ({
  month: '2026-12',
  products: [{ id: 'p1', code: 'P1', name: 'One' }, { id: 'p2', code: 'P2', name: 'Two' }],
  reps: [{ repId: 'r1', repName: 'Rep 1', units: { p1: 10, p2: 5 } }, { repId: 'r2', repName: 'Rep 2', units: { p1: 20, p2: 0 } }],
  batches: [{ productId: 'p1', batch: 'B1', expiry: '2027-01-01', available: 50 }, { productId: 'p2', batch: 'B2', expiry: '2027-02-01', available: 10 }],
});

type Cmp = { setCell(r: unknown, p: unknown, t: string): void; save(): void; setMonth(m: string): void };

function open() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SampleAllocation);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/samples/allocations') && r.method === 'GET').flush(alloc());
  f.detectChanges();
  const a = alloc();
  const type = (rep: number, prod: number, text: string) => { (f.componentInstance as unknown as Cmp).setCell(a.reps[rep], a.products[prod], text); f.detectChanges(); };
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp, type };
}
const saveDisabled = (el: HTMLElement) => (q(el, 'save')?.querySelector('button') as HTMLButtonElement).disabled;

describe('Sample allocation screen', () => {
  it('shows a cell per rep and product with row and column totals', () => {
    const { el } = open();
    expect(el.querySelectorAll('td input').length).toBe(4);
    expect([...el.querySelectorAll('[data-testid="row-total"]')].map((x) => x.textContent?.trim())).toEqual(['15', '20']);
    expect([...el.querySelectorAll('[data-testid="col-total"]')].map((x) => x.textContent?.trim())).toEqual(['30 / 50', '5 / 10']);
    expect(saveDisabled(el)).toBe(true);
  });

  it('updates the totals as units are typed and sends only the changed cells', () => {
    const { ctrl, f, el, cmp, type } = open();
    type(0, 1, '8');
    expect(q(el, 'col-total')?.textContent).toBeTruthy();
    expect([...el.querySelectorAll('[data-testid="row-total"]')][0].textContent?.trim()).toBe('18');
    expect(saveDisabled(el)).toBe(false);
    cmp.save();
    const req = ctrl.expectOne((r) => r.url.endsWith('/samples/allocations') && r.method === 'PUT');
    expect(req.request.body).toEqual({ month: expect.stringMatching(/^\d{4}-\d{2}$/), rows: [{ repId: 'r1', productId: 'p2', units: 8 }] });
    req.flush({ ...alloc(), reps: [{ repId: 'r1', repName: 'Rep 1', units: { p1: 10, p2: 8 } }, alloc().reps[1]] });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
    expect(saveDisabled(el)).toBe(true);
  });

  it('blocks saving a value that is not a whole number', () => {
    const { ctrl, el, cmp, type } = open();
    type(0, 0, '1.5');
    expect(q(el, 'invalid')).not.toBeNull();
    expect(saveDisabled(el)).toBe(true);
    cmp.save();
    ctrl.expectNone((r) => r.method === 'PUT');
    type(0, 0, '12');
    expect(q(el, 'invalid')).toBeNull();
    expect(saveDisabled(el)).toBe(false);
  });

  it('warns and blocks saving when a product is allocated beyond the warehouse', () => {
    const { ctrl, el, cmp, type } = open();
    type(1, 1, '9');
    expect(q(el, 'over')?.textContent).toContain('Two');
    expect(saveDisabled(el)).toBe(true);
    cmp.save();
    ctrl.expectNone((r) => r.method === 'PUT');
    type(1, 1, '5');
    expect(q(el, 'over')).toBeNull();
  });

  it('shows the server message when saving is refused', () => {
    const { ctrl, f, el, cmp, type } = open();
    type(0, 0, '30');
    cmp.save();
    ctrl.expectOne((r) => r.method === 'PUT').flush({ error: 'One: 80 units allocated, only 50 in the warehouse.' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(q(el, 'notice')?.textContent).toContain('only 50');
  });

  it('loads another month', () => {
    const { ctrl, cmp } = open();
    cmp.setMonth('2026-11');
    expect(ctrl.expectOne((r) => r.url.endsWith('/samples/allocations')).request.params.get('month')).toBe('2026-11');
  });
});
