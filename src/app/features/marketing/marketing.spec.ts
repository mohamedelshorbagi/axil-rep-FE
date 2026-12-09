import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../core/auth/auth.service';
import { MarketingRequest, emptyDraft, isMoney, parseSalesCsv, requestActions, roiText, validateDecision, validateDraft, validateRange, validateSpend } from '../../core/marketing/marketing.api';
import { MarketingRequests } from './marketing-requests/marketing-requests';
import { Roi } from './roi/roi';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const req = (over: Partial<MarketingRequest> = {}): MarketingRequest => ({
  id: 'm1', repId: 'r1', repName: 'Rep One', doctorId: 'd1', doctorName: 'Dr A', activity: 'Dinner', details: null, plannedDate: null, requestedAmount: 500, status: 'pending',
  decidedBy: null, decidedAt: null, rejectReason: null, spentTotal: 0, createdAt: '2026-12-05T08:00:00Z', ...over,
});

describe('marketing helpers', () => {
  it('accepts money above zero with two decimals', () => {
    expect(isMoney(10.25)).toBe(true);
    expect(isMoney(0)).toBe(false);
    expect(isMoney(1.005)).toBe(false);
    expect(isMoney(null)).toBe(false);
    expect(isMoney(100_000_001)).toBe(false);
  });
  it('checks the request form', () => {
    const ok = { ...emptyDraft(), doctorId: 'd', activity: 'A', requestedAmount: 5 };
    expect(validateDraft(ok)).toBeNull();
    expect(validateDraft({ ...ok, doctorId: '' })).toBe('marketing.err.doctor');
    expect(validateDraft({ ...ok, activity: ' ' })).toBe('marketing.err.activity');
    expect(validateDraft({ ...ok, details: 'x'.repeat(1001) })).toBe('marketing.err.details');
    expect(validateDraft({ ...ok, requestedAmount: 0 })).toBe('marketing.err.amount');
  });
  it('checks spend and decisions', () => {
    expect(validateSpend(5, '', '2026-12-01')).toBeNull();
    expect(validateSpend(5, '', '')).toBe('marketing.err.spentOn');
    expect(validateSpend(-1, '', '2026-12-01')).toBe('marketing.err.amount');
    expect(validateDecision(true, '')).toBeNull();
    expect(validateDecision(false, ' ')).toBe('marketing.err.reason');
  });
  it('allows cancel and decide only while pending and spend only when approved', () => {
    expect(requestActions('pending')).toEqual({ cancel: true, decide: true, spend: false });
    expect(requestActions('approved')).toEqual({ cancel: false, decide: false, spend: true });
    expect(requestActions('rejected')).toEqual({ cancel: false, decide: false, spend: false });
  });
  it('checks the month range', () => {
    expect(validateRange('2026-01', '2026-12')).toBeNull();
    expect(validateRange('', '2026-12')).toBe('marketing.err.range');
    expect(validateRange('2026-05', '2026-01')).toBe('marketing.err.order');
    expect(validateRange('2020-01', '2026-12')).toBe('marketing.err.long');
  });
  it('shows ROI as a percentage and blank without cost', () => {
    expect(roiText(0.25)).toBe('25.0%');
    expect(roiText(-0.5)).toBe('-50.0%');
    expect(roiText(null)).toBe('');
  });
  it('parses the sales CSV', () => {
    expect(parseSalesCsv('pharmacy_code,month,amount\nP1,2026-01,100.5\nP2,2026-02,').rows).toEqual([{ pharmacyCode: 'P1', month: '2026-01', amount: 100.5 }, { pharmacyCode: 'P2', month: '2026-02', amount: null }]);
    expect(parseSalesCsv('x').error).toBe('marketing.csv.empty');
    expect(parseSalesCsv('a,b,c\nP1,2026-01,1').error).toBe('marketing.csv.header');
    expect(parseSalesCsv('pharmacy_code,month,amount\nP1,2026-01')).toMatchObject({ error: 'marketing.csv.line', line: 2 });
    expect(parseSalesCsv('pharmacy_code,month,amount\nP1,2026-01,zz')).toMatchObject({ error: 'marketing.csv.amount', line: 2 });
  });
});

function setup<T>(cmp: new () => T, perms: string[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } }] });
  return { ctrl: TestBed.inject(HttpTestingController), f: TestBed.createComponent(cmp) };
}

describe('Marketing requests screen', () => {
  type Cmp = { startNew(): void; save(): void; form(): { doctorId: string; activity: string; requestedAmount: number | null } | null; askReject(x: MarketingRequest): void; reject(): void; reason: string };
  function open(perms: string[], items: MarketingRequest[] = [req(), req({ id: 'm2', status: 'approved', spentTotal: 20 })]) {
    const { ctrl, f } = setup(MarketingRequests, perms);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/marketing/requests') && r.params.get('status') === 'pending').flush({ items, total: items.length });
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
  }

  it('gives a rep cancel and spend, and no decision buttons', () => {
    const { el } = open(['marketing.request']);
    const cards = el.querySelectorAll('[data-testid="request"]');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('[data-testid="cancel"]')).not.toBeNull();
    expect(cards[0].querySelector('[data-testid="approve"]')).toBeNull();
    expect(cards[1].querySelector('[data-testid="spend"]')).not.toBeNull();
    expect(cards[1].querySelector('[data-testid="spent"]')?.textContent).toContain('20.00');
    expect(q(el, 'new')).not.toBeNull();
  });

  it('gives a manager approve and reject only, on pending requests', () => {
    const { el } = open(['marketing.manage']);
    const cards = el.querySelectorAll('[data-testid="request"]');
    expect(cards[0].querySelector('[data-testid="approve"]')).not.toBeNull();
    expect(cards[1].querySelector('[data-testid="approve"]')).toBeNull();
    expect(cards[0].querySelector('[data-testid="cancel"]')).toBeNull();
    expect(q(el, 'new')).toBeNull();
  });

  it('does not send a bad form, then creates the request', () => {
    const { ctrl, f, el, cmp } = open(['marketing.request']);
    cmp.startNew();
    ctrl.expectOne((r) => r.url.includes('/doctors')).flush({ items: [], total: 0 });
    cmp.save(); f.detectChanges();
    ctrl.expectNone((r) => r.method === 'POST');
    expect(q(el, 'form-error')).not.toBeNull();
    Object.assign(cmp.form()!, { doctorId: 'd1', activity: ' Dinner ', requestedAmount: 500 });
    cmp.save();
    const r = ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/marketing/requests'));
    expect(r.request.body).toMatchObject({ doctorId: 'd1', activity: 'Dinner', details: null, plannedDate: null, requestedAmount: 500 });
    expect(typeof r.request.body.clientRequestId).toBe('string');
    r.flush(req());
    ctrl.expectOne((x) => x.url.endsWith('/marketing/requests') && x.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });

  it('approves, and rejects only with a reason', () => {
    const { ctrl, f, el, cmp } = open(['marketing.manage']);
    (el.querySelector('[data-testid="approve"] button') as HTMLButtonElement).click();
    const a = ctrl.expectOne((x) => x.url.endsWith('/marketing/requests/m1/decision'));
    expect(a.request.body).toEqual({ approve: true, reason: null });
    a.flush(req({ status: 'approved' }));
    ctrl.expectOne((x) => x.method === 'GET' && x.url.endsWith('/marketing/requests')).flush({ items: [], total: 0 });

    cmp.askReject(req()); cmp.reason = ' '; cmp.reject(); f.detectChanges();
    ctrl.expectNone((x) => x.url.includes('/decision'));
    cmp.reason = 'No budget'; cmp.reject();
    const r = ctrl.expectOne((x) => x.url.endsWith('/marketing/requests/m1/decision'));
    expect(r.request.body).toEqual({ approve: false, reason: 'No budget' });
  });
});

describe('ROI screen', () => {
  const line = (over = {}) => ({ id: 'x', name: 'Rep One', cost: 100, currentSales: 500, previousSales: 200, increase: 300, roi: 2, ...over });
  const report = { from: '2026-01-01', to: '2026-03-01', previousFrom: '2025-10-01', previousTo: '2025-12-01', doctors: [line({ id: 'd', name: 'Dr A', roi: null, cost: 0 })], reps: [line()], total: line({ name: 'Total' }) };
  function open() {
    const { ctrl, f } = setup(Roi, ['marketing.manage']);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { from: string; to: string; csv: string; load(): void; check(): void; upload(): void } };
  }

  it('asks for the report for the chosen months and shows ROI, blank without cost', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.from = '2026-01'; cmp.to = '2026-03'; cmp.load();
    const r = ctrl.expectOne((x) => x.url.endsWith('/marketing/roi'));
    expect(r.request.params.get('from')).toBe('2026-01');
    r.flush(report); f.detectChanges();
    expect(el.querySelectorAll('[data-testid="rep-row"]').length).toBe(1);
    expect(el.querySelector('[data-testid="rep-row"] [data-testid="roi"]')?.textContent).toContain('200.0%');
    expect(el.querySelector('[data-testid="doctor-row"] [data-testid="roi"]')?.textContent?.trim()).toBe('');
    expect(q(el, 'total')?.textContent).toContain('200.0%');
  });

  it('does not ask when the range is wrong', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.from = '2026-05'; cmp.to = '2026-01'; cmp.load(); f.detectChanges();
    ctrl.expectNone((x) => x.url.endsWith('/marketing/roi'));
    expect(q(el, 'error')).not.toBeNull();
  });

  it('uploads sales only after a clean preview', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.csv = 'pharmacy_code,month,amount\nP1,2026-01,100';
    cmp.check();
    const pv = ctrl.expectOne((x) => x.url.endsWith('/marketing/sales/preview'));
    expect(pv.request.body).toEqual([{ pharmacyCode: 'P1', month: '2026-01', amount: 100 }]);
    pv.flush({ rows: [{ line: 1, pharmacyCode: 'P1', month: '2026-01-01', amount: 100, pharmacyId: 'p', error: null }], valid: 1, invalid: 0 });
    f.detectChanges();
    cmp.upload();
    ctrl.expectOne((x) => x.method === 'POST' && x.url.endsWith('/marketing/sales')).flush(1);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });

  it('blocks the upload when a row has an error', () => {
    const { ctrl, f, cmp } = open();
    cmp.csv = 'pharmacy_code,month,amount\nP9,2026-01,100';
    cmp.check();
    ctrl.expectOne((x) => x.url.endsWith('/marketing/sales/preview')).flush({ rows: [{ line: 1, pharmacyCode: 'P9', month: null, amount: 100, pharmacyId: null, error: 'Pharmacy not found.' }], valid: 0, invalid: 1 });
    f.detectChanges();
    cmp.upload();
    ctrl.expectNone((x) => x.method === 'POST' && x.url.endsWith('/marketing/sales'));
  });
});
