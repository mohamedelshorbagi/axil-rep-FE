import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { CSV_HEADER, checkCsv, firstOfMonth, parseForecastLines } from '../../../core/forecast/forecast.api';
import { EmployeeSales } from '../employee-sales/employee-sales';
import { Forecast } from './forecast';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('forecast helpers', () => {
  it('turns a month into its first day', () => {
    expect(firstOfMonth('2027-03')).toBe('2027-03-01');
    expect(firstOfMonth('')).toBe('');
  });
  it('reads product lines and names the first bad one', () => {
    expect(parseForecastLines('CARD-10, 500\nB2;7\n\n').items).toEqual([{ productCode: 'CARD-10', quantity: 500 }, { productCode: 'B2', quantity: 7 }]);
    expect(parseForecastLines('CARD-10')).toMatchObject({ error: 'forecast.err.line', line: 1 });
    expect(parseForecastLines('A,1\nB,-2')).toMatchObject({ error: 'forecast.err.qty', line: 2 });
    expect(parseForecastLines('A,1\na,2')).toMatchObject({ error: 'forecast.err.dup', line: 2 });
    expect(parseForecastLines('  ')).toMatchObject({ error: 'forecast.err.none' });
  });
  it('checks the csv header and size', () => {
    expect(checkCsv(CSV_HEADER)).toBe('sales.err.empty');
    expect(checkCsv('a,b\n1,2')).toBe('sales.err.header');
    expect(checkCsv(`${CSV_HEADER}\nx@y.com,2026-12,,,100`)).toBeNull();
    expect(checkCsv(`${CSV_HEADER}\n${'r\n'.repeat(5001)}`)).toBe('sales.err.many');
  });
});

describe('Forecast screen', () => {
  function open(manage: boolean) {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => manage && p === 'forecast.manage' } }] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Forecast);
    f.detectChanges();
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/forecast')).flush([
      { period: '2026-12-01', productId: 'p1', productCode: 'CARD-10', nameEn: 'Cardiora', nameAr: 'كارديورا', quantity: 500 },
      { period: '2026-12-01', productId: 'p2', productCode: 'B', nameEn: 'B', nameAr: 'ب', quantity: 100 }]);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { month: string; text: string; save(): void } };
  }

  it('groups rows by month with the month total, and hides the editor from viewers', () => {
    const { el } = open(false);
    expect(el.querySelectorAll('[data-testid="month"]').length).toBe(1);
    expect(q(el, 'month')?.textContent).toContain('600');
    expect(q(el, 'set')).toBeNull();
  });

  it('saves a month from lines, and shows server answers', () => {
    const { ctrl, f, el, cmp } = open(true);
    expect(q(el, 'set')).not.toBeNull();
    cmp.month = '2027-01'; cmp.text = 'CARD-10, 600';
    cmp.save();
    const put = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/forecast'));
    expect(put.request.body).toEqual({ period: '2027-01-01', items: [{ productCode: 'CARD-10', quantity: 600 }] });
    put.flush({ period: '2027-01-01', created: 1, updated: 0 });
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/forecast')).flush([]);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });

  it('does not send a bad line', () => {
    const { ctrl, f, el, cmp } = open(true);
    cmp.month = '2027-01'; cmp.text = 'oops';
    cmp.save();
    f.detectChanges();
    ctrl.expectNone((r) => r.method === 'PUT');
    expect(q(el, 'form-error')).not.toBeNull();
  });
});

describe('EmployeeSales screen', () => {
  type Cmp = { csv: string; check(): void; upload(): void };
  function open() {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(EmployeeSales);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/employee-sales/imports')).flush([]);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
  }
  const row = (line: number, error: string | null = null) => ({ line, employeeEmail: 'a@b.com', month: '2026-12-01', productCode: null, quantity: null, amount: 100, replaces: false, error });

  it('checks the file first and keeps Upload off while any row has a problem', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.csv = `${CSV_HEADER}\na@b.com,2026-12,,,100\nbad,2026-12,,,5`;
    cmp.check();
    ctrl.expectOne((r) => r.url.endsWith('/employee-sales/preview')).flush({ rows: [row(2), row(3, 'Unknown employee')], valid: 1, invalid: 1, replaces: 0 });
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="prow"]').length).toBe(2);
    expect(q(el, 'upload-btn')!.querySelector('button')!.disabled).toBe(true);
    expect(el.textContent).toContain('Unknown employee');
  });

  it('uploads a clean file, then shows the result and refreshes the history', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.csv = `${CSV_HEADER}\na@b.com,2026-12,,,100`;
    cmp.check();
    ctrl.expectOne((r) => r.url.endsWith('/preview')).flush({ rows: [row(2)], valid: 1, invalid: 0, replaces: 0 });
    f.detectChanges();
    expect(q(el, 'upload-btn')!.querySelector('button')!.disabled).toBe(false);
    cmp.upload();
    ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/employee-sales/upload')).flush({ importId: 'i1', rows: 1, replaced: 0 });
    ctrl.expectOne((r) => r.url.endsWith('/employee-sales/imports')).flush([{ id: 'i1', fileName: 'x.csv', rowCount: 1, uploadedByName: 'Me', createdAt: '2026-12-07T10:00:00Z' }]);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="import"]').length).toBe(1);
    expect(q(el, 'preview')).toBeNull();
  });

  it('rejects a file without the header before calling the server', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.csv = 'a,b\n1,2';
    cmp.check();
    f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/preview'));
    expect(q(el, 'error')).not.toBeNull();
  });
});
