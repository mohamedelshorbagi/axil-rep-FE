import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { MasterItem } from '../../core/admin/admin.api';
import { AdminMasterData, validateMaster } from './master-data/master-data';
import { AdminPricingRules, validateRule } from './pricing-rules/pricing-rules';

function setup() {
  localStorage.clear();
  // the PrimeNG tab list watches its size; jsdom has no ResizeObserver
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  return TestBed.inject(HttpTestingController);
}
const url = (c: HttpTestingController, path: string) => c.expectOne((r) => r.url.includes(path));

describe('validateRule', () => {
  it('accepts the seeded values', () => {
    expect(validateRule('cash_discount_pct', 2)).toBeNull();
    expect(validateRule('points_expiry_months', 12)).toBeNull();
    expect(validateRule('point_value_egp', 0.1)).toBeNull();
  });
  it('rejects empty, negative and over-precise numbers', () => {
    expect(validateRule('cash_discount_pct', null)).toBe('pricing.err.required');
    expect(validateRule('point_value_egp', -1)).toBe('pricing.err.negative');
    expect(validateRule('point_value_egp', 0.12345)).toBe('pricing.err.decimals');
  });
  it('applies the per-rule limits', () => {
    expect(validateRule('cash_discount_pct', 100.5)).toBe('pricing.err.percent');
    expect(validateRule('points_expiry_months', 6.5)).toBe('pricing.err.months');
    expect(validateRule('points_expiry_months', 121)).toBe('pricing.err.months');
    expect(validateRule('egp_per_point', 0)).toBe('pricing.err.positive');
  });
});

describe('AdminPricingRules', () => {
  const rules = [
    { key: 'cash_discount_pct', value: 2, unit: 'percent', description: '', updatedAt: '' },
    { key: 'points_expiry_months', value: 12, unit: 'months', description: '', updatedAt: '' },
  ];
  type Cmp = { setDraft(k: string, v: number | null): void; save(r: (typeof rules)[number]): void; confirming(): unknown; rules(): typeof rules; changed(r: (typeof rules)[number]): boolean };

  it('lists the rules and keeps Save off until a valid change is made', () => {
    const ctrl = setup();
    const f = TestBed.createComponent(AdminPricingRules);
    f.detectChanges();
    url(ctrl, '/admin/pricing-rules').flush(rules);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="rule-row"]').length).toBe(2);
    const cmp = f.componentInstance as unknown as Cmp;
    expect(cmp.changed(rules[0])).toBe(false);
    cmp.setDraft('cash_discount_pct', 150);
    f.detectChanges();
    expect(el.textContent).toContain('pricing.err.percent');
  });

  it('saves the new value and shows it as the saved one', () => {
    const ctrl = setup();
    const f = TestBed.createComponent(AdminPricingRules);
    f.detectChanges();
    url(ctrl, '/admin/pricing-rules').flush(rules);
    const cmp = f.componentInstance as unknown as Cmp;
    cmp.setDraft('cash_discount_pct', 3);
    cmp.save(rules[0]);
    const put = url(ctrl, '/admin/pricing-rules/cash_discount_pct');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ value: 3 });
    put.flush({ ...rules[0], value: 3 });
    expect(cmp.rules()[0].value).toBe(3);
    expect(cmp.changed(cmp.rules()[0])).toBe(false);
  });

  it('does not send an invalid value', () => {
    const ctrl = setup();
    const f = TestBed.createComponent(AdminPricingRules);
    f.detectChanges();
    url(ctrl, '/admin/pricing-rules').flush(rules);
    const cmp = f.componentInstance as unknown as Cmp;
    cmp.setDraft('points_expiry_months', 0);
    cmp.save(rules[1]);
    ctrl.expectNone((r) => r.method === 'PUT');
  });

  it('shows the server message when it refuses', () => {
    const ctrl = setup();
    const f = TestBed.createComponent(AdminPricingRules);
    f.detectChanges();
    url(ctrl, '/admin/pricing-rules').flush(rules);
    const cmp = f.componentInstance as unknown as Cmp;
    cmp.setDraft('cash_discount_pct', 3);
    cmp.save(rules[0]);
    url(ctrl, '/admin/pricing-rules/cash_discount_pct').flush({ error: 'Not allowed here.' }, { status: 400, statusText: 'Bad' });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Not allowed here.');
    expect(cmp.confirming()).toBeNull();
  });
});

describe('validateMaster', () => {
  const ok = { code: 'c', nameEn: 'C', nameAr: 'ج', active: true };
  it('needs a code and both names', () => {
    expect(validateMaster('areas', { ...ok, code: ' ', nameEn: '', nameAr: '' })).toEqual({
      code: 'master.err.codeRequired', nameEn: 'master.err.nameRequired', nameAr: 'master.err.nameRequired',
    });
  });
  it('limits the code length, needs a class kind and bounds the line order', () => {
    expect(validateMaster('areas', { ...ok, code: 'x'.repeat(41) })).toEqual({ code: 'master.err.codeLong' });
    expect(validateMaster('classes', ok)).toEqual({ kind: 'master.err.kindRequired' });
    expect(validateMaster('classes', { ...ok, kind: 'doctor' })).toEqual({});
    expect(validateMaster('product-lines', { ...ok, sortOrder: 10_001 })).toEqual({ sortOrder: 'master.err.sortOrder' });
    expect(validateMaster('product-lines', { ...ok, sortOrder: 5 })).toEqual({});
  });
});

describe('AdminMasterData', () => {
  const area = (id: string, over: Partial<MasterItem> = {}): MasterItem => ({
    id, code: id, nameEn: 'Area ' + id, nameAr: 'منطقة', active: true, parentId: null, kind: null, sortOrder: null, ...over,
  });
  type Cmp = {
    select(l: string): void; openForm(i: MasterItem | null): void; saveForm(): void; remove(i: MasterItem): void;
    form: Record<string, unknown>; items(): MasterItem[]; notice(): { severity: string; text: string } | null; formError(): string | null; errors(): Record<string, string>;
  };

  function open() {
    const ctrl = setup();
    const f = TestBed.createComponent(AdminMasterData);
    f.detectChanges();
    url(ctrl, '/master/areas').flush([area('g1'), area('c1', { parentId: 'g1' })]);
    f.detectChanges();
    return { ctrl, f, cmp: f.componentInstance as unknown as Cmp };
  }

  it('shows the areas first and loads another list when its tab is chosen', () => {
    const { ctrl, f, cmp } = open();
    expect((f.nativeElement as HTMLElement).querySelectorAll('[data-testid="master-row"]').length).toBe(2);
    cmp.select('specialties');
    const req = url(ctrl, '/master/specialties');
    expect(req.request.params.get('includeInactive')).toBe('true');
    req.flush([area('s1')]);
    url(ctrl, '/master/areas').flush([]);   // area names are still loaded for the parent column
    expect(cmp.items().length).toBe(1);
  });

  it('creates an item and reloads the list', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(null);
    cmp.form['code'] = 'new';
    cmp.form['nameEn'] = 'New';
    cmp.form['nameAr'] = 'جديد';
    cmp.saveForm();
    const post = url(ctrl, '/admin/master/areas');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toMatchObject({ code: 'new', nameEn: 'New', nameAr: 'جديد', active: true });
    post.flush(area('new'));
    url(ctrl, '/master/areas').flush([area('new')]);
    expect(cmp.notice()?.severity).toBe('success');
  });

  it('does not send an invalid form', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(null);
    cmp.saveForm();
    ctrl.expectNone((r) => r.method === 'POST');
    expect(Object.keys(cmp.errors()).sort()).toEqual(['code', 'nameAr', 'nameEn']);
  });

  it('edits with PUT and shows a duplicate-code conflict in the form', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(cmp.items()[0]);
    cmp.form['nameEn'] = 'Renamed';
    cmp.saveForm();
    const put = url(ctrl, '/admin/master/areas/g1');
    expect(put.request.method).toBe('PUT');
    put.flush({ error: 'That code is already used.' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.formError()).toBe('That code is already used.');
  });

  it('tells the user to deactivate when an item is in use', () => {
    const { ctrl, cmp } = open();
    cmp.remove(cmp.items()[0]);
    const del = url(ctrl, '/admin/master/areas/g1');
    expect(del.request.method).toBe('DELETE');
    del.flush({ error: 'This item is in use. Deactivate it instead.' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.notice()).toEqual({ severity: 'error', text: 'This item is in use. Deactivate it instead.' });
  });
});
