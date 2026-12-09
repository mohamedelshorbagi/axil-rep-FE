import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Suggestion, changeRows, validateReview } from '../../../core/suggestions/suggestions.api';
import { Suggestions } from './suggestions';

const sug = (over: Partial<Suggestion> = {}): Suggestion => ({
  id: 's1', entityType: 'doctor', entityId: 'd1', entityName: 'Dr Mona', changes: { phone: { from: '010', to: '011' }, visitDays: { from: null, to: [1, 3] } }, note: 'moved clinic',
  proposedBy: 'u1', proposedByName: 'Rep Amr', status: 'pending', reviewedBy: null, reviewedAt: null, rejectReason: null, createdAt: '2026-12-06T10:00:00Z', ...over,
});
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('suggestion helpers', () => {
  it('shows each changed field before and after, in plain text', () => {
    expect(changeRows(sug())).toEqual([{ field: 'phone', from: '010', to: '011' }, { field: 'visitDays', from: '', to: '1, 3' }]);
  });
  it('needs a reason only to reject, and not too long', () => {
    expect(validateReview(true, '')).toBeNull();
    expect(validateReview(false, '  ')).toBe('suggest.err.reason');
    expect(validateReview(false, 'x'.repeat(501))).toBe('suggest.err.reasonLong');
    expect(validateReview(false, 'wrong number')).toBeNull();
  });
});

describe('Suggestions screen', () => {
  type Cmp = { approve(s: Suggestion): void; askReject(s: Suggestion): void; confirmReject(): void; setStatus(s: string): void; reason: string };
  function open() {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Suggestions);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/master-data/suggestions') && r.params.get('status') === 'pending').flush({ items: [sug()], total: 1 });
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
  }

  it('lists pending suggestions with the proposed changes and the note', () => {
    const { el } = open();
    expect(q(el, 'entity')?.textContent).toContain('Dr Mona');
    expect(el.querySelectorAll('[data-testid="change"]').length).toBe(2);
    expect(q(el, 'note')?.textContent).toContain('moved clinic');
    expect(q(el, 'approve')).not.toBeNull();
  });

  it('approves and reloads the list', () => {
    const { ctrl, f, cmp, el } = open();
    cmp.approve(sug());
    const r = ctrl.expectOne((x) => x.url.endsWith('/master-data/suggestions/s1/review'));
    expect(r.request.body).toEqual({ approve: true, reason: null });
    r.flush(sug({ status: 'approved' }));
    ctrl.expectOne((x) => x.url.endsWith('/master-data/suggestions') && x.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
    expect(q(el, 'empty')).not.toBeNull();
  });

  it('will not reject without a reason, then rejects with it', () => {
    const { ctrl, f, cmp } = open();
    cmp.askReject(sug());
    cmp.reason = ' ';
    cmp.confirmReject();
    ctrl.expectNone((x) => x.url.endsWith('/review'));
    cmp.reason = 'wrong number';
    cmp.confirmReject();
    const r = ctrl.expectOne((x) => x.url.endsWith('/master-data/suggestions/s1/review'));
    expect(r.request.body).toEqual({ approve: false, reason: 'wrong number' });
    r.flush({ error: 'That suggestion was already answered.' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne((x) => x.url.endsWith('/master-data/suggestions') && x.method === 'GET').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(q(f.nativeElement, 'notice')?.textContent).toContain('already answered');
  });

  it('shows the other status when its tab is chosen', () => {
    const { ctrl, cmp } = open();
    cmp.setStatus('approved');
    ctrl.expectOne((x) => x.url.endsWith('/master-data/suggestions') && x.params.get('status') === 'approved').flush({ items: [], total: 0 });
  });
});
