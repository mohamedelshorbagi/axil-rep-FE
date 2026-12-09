import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { Expense, monthRange, parseTargetCsv, validateDecision } from '../../../core/targets/targets.api';
import { ExpensesApproval } from '../expenses-approval/expenses-approval';
import { Targets } from './targets';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1', repId: 'r1', repName: 'Rep One', expenseTypeId: 't1', typeNameEn: 'Fuel', typeNameAr: 'وقود', amount: 120.5, expenseDate: '2026-12-05', description: null,
  receiptFileId: 'f1', status: 'submitted', decidedBy: null, decidedAt: null, rejectReason: null, createdAt: '2026-12-05T08:00:00Z', ...over,
});

describe('targets helpers', () => {
  it('turns a month into its first and last day', () => {
    expect(monthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(monthRange('2026-13')).toBeNull();
    expect(monthRange('')).toBeNull();
  });
  it('parses the CSV and reports the first problem', () => {
    const ok = parseTargetCsv('rep_email,metric,amount\r\na@x.com,Value,1000.50\n\nb@x.com,visits,40');
    expect(ok.error).toBeNull();
    expect(ok.rows).toEqual([{ repEmail: 'a@x.com', metric: 'value', amount: 1000.5 }, { repEmail: 'b@x.com', metric: 'visits', amount: 40 }]);
    expect(parseTargetCsv('').error).toBe('targets.err.empty');
    expect(parseTargetCsv('a,b,c\nx,y,1').error).toBe('targets.err.header');
    expect(parseTargetCsv('rep_email,metric,amount\na@x.com,value')).toMatchObject({ error: 'targets.err.line', line: 2 });
    expect(parseTargetCsv('rep_email,metric,amount\na@x.com,value,abc')).toMatchObject({ error: 'targets.err.amount', line: 2 });
  });
  it('needs a reason only to reject', () => {
    expect(validateDecision(true, '')).toBeNull();
    expect(validateDecision(false, '  ')).toBe('expenses.err.reason');
    expect(validateDecision(false, 'x'.repeat(501))).toBe('expenses.err.reasonLong');
  });
});

function setup<T>(cmp: new () => T, perms: string[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } }] });
  return { ctrl: TestBed.inject(HttpTestingController), f: TestBed.createComponent(cmp) };
}

describe('Targets screen', () => {
  const report = { periodStart: '2026-12-01', periodEnd: '2026-12-31', lines: [{ repId: 'r1', repName: 'Rep One', metric: 'value', amount: 1000, achieved: 500, percent: 50 }] };
  function open(perms: string[]) {
    const { ctrl, f } = setup(Targets, perms);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/targets') && r.method === 'GET').flush(report);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { csv: string; check(): void; upload(): void } };
  }

  it('shows the report and hides upload without targets.manage', () => {
    const { el } = open(['targets.view']);
    expect(el.querySelectorAll('[data-testid="line"]').length).toBe(1);
    expect(q(el, 'pct')?.textContent).toContain('50%');
    expect(q(el, 'upload')).toBeNull();
  });

  it('checks the CSV, then uploads only when every row is good', () => {
    const { ctrl, f, el, cmp } = open(['targets.manage']);
    cmp.csv = 'bad';
    cmp.check(); f.detectChanges();
    expect(q(el, 'form-error')).not.toBeNull();
    ctrl.expectNone((r) => r.method === 'POST');

    cmp.csv = 'rep_email,metric,amount\na@x.com,value,100';
    cmp.check();
    const pv = ctrl.expectOne((r) => r.url.endsWith('/targets/preview'));
    expect(pv.request.body).toMatchObject({ periodStart: expect.stringMatching(/-01$/), rows: [{ repEmail: 'a@x.com', metric: 'value', amount: 100 }] });
    pv.flush({ rows: [{ line: 1, repEmail: 'a@x.com', metric: 'value', amount: 100, repId: 'r1', existingAmount: 80, error: null }], valid: 1, invalid: 0, replaces: 1 });
    f.detectChanges();
    expect(q(el, 'summary')?.textContent).toContain('1');
    cmp.upload();
    ctrl.expectOne((r) => r.url.endsWith('/targets/upload')).flush(1);
    ctrl.expectOne((r) => r.url.endsWith('/targets') && r.method === 'GET').flush(report);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });

  it('does not upload when the preview has bad rows', () => {
    const { ctrl, f, cmp } = open(['targets.manage']);
    cmp.csv = 'rep_email,metric,amount\na@x.com,value,100';
    cmp.check();
    ctrl.expectOne((r) => r.url.endsWith('/targets/preview')).flush({ rows: [{ line: 1, repEmail: 'a@x.com', metric: 'value', amount: 100, repId: null, existingAmount: null, error: 'Unknown rep' }], valid: 0, invalid: 1, replaces: 0 });
    f.detectChanges();
    cmp.upload();
    ctrl.expectNone((r) => r.url.endsWith('/targets/upload'));
  });
});

describe('Expense approvals screen', () => {
  function open() {
    const { ctrl, f } = setup(ExpensesApproval, ['expenses.approve']);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/expenses') && r.params.get('status') === 'submitted').flush({ items: [expense(), expense({ id: 'e2', status: 'rejected', rejectReason: 'No receipt' })], total: 2, totalAmount: 241 });
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { reason: string; askReject(x: Expense): void; reject(): void } };
  }

  it('offers approve and reject only on waiting claims', () => {
    const { el } = open();
    const cards = el.querySelectorAll('[data-testid="expense"]');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('[data-testid="approve"]')).not.toBeNull();
    expect(cards[1].querySelector('[data-testid="approve"]')).toBeNull();
    expect(cards[1].querySelector('[data-testid="why"]')).not.toBeNull();
    expect(q(el, 'total')?.textContent).toContain('241.00');
  });

  it('approves a claim and reloads', () => {
    const { ctrl, f, el } = open();
    (el.querySelector('[data-testid="approve"] button') as HTMLButtonElement).click();
    const r = ctrl.expectOne((x) => x.url.endsWith('/expenses/e1/decision'));
    expect(r.request.body).toEqual({ approve: true, reason: null });
    r.flush(expense({ status: 'approved' }));
    ctrl.expectOne((x) => x.url.endsWith('/expenses')).flush({ items: [], total: 0, totalAmount: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });

  it('will not reject without a reason, then rejects with one', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.askReject(expense()); cmp.reason = '  '; cmp.reject(); f.detectChanges();
    ctrl.expectNone((r) => r.url.includes('/decision'));
    cmp.reason = 'Too high'; cmp.reject();
    const r = ctrl.expectOne((x) => x.url.endsWith('/expenses/e1/decision'));
    expect(r.request.body).toEqual({ approve: false, reason: 'Too high' });
    r.flush(expense({ status: 'rejected' }));
    ctrl.expectOne((x) => x.url.endsWith('/expenses')).flush({ items: [], total: 0, totalAmount: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });
});
