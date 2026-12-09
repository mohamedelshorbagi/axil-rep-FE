import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { Product, ProductInput } from '../../../core/catalog/catalog.api';
import { Products, validateProduct } from './products';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1', code: 'P1', lineId: 'l1', nameEn: 'Panadol', nameAr: 'بانادول', dose: '500 mg', pack: null, pharmacyPrice: 100.5, publicPrice: 120,
  productDiscountPct: 5, descriptionEn: null, descriptionAr: null, useEn: null, useAr: null, howToEn: null, howToAr: null, storageEn: null, storageAr: null,
  availabilityOverride: 'auto', active: true, preOrder: false, availableStock: null, ...over,
});

const valid: ProductInput = {
  code: 'P1', lineId: 'l1', nameEn: 'A', nameAr: 'ب', dose: null, pack: null, pharmacyPrice: 10, publicPrice: 12, productDiscountPct: 0,
  descriptionEn: null, descriptionAr: null, useEn: null, useAr: null, howToEn: null, howToAr: null, storageEn: null, storageAr: null, active: true,
};

function setup(permissions: string[]) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), providePrimeNG(),
      { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.includes(p) } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}
const url = (c: HttpTestingController, path: string) => c.expectOne((r) => r.url.includes(path));
const lines = [{ id: 'l1', code: 'c', nameEn: 'Cardio', nameAr: 'قلب', active: true, parentId: null, kind: null, sortOrder: 1 }];

type Cmp = {
  openForm(p: Product | null): void; saveForm(): void; setAvailability(p: Product, v: string): void;
  form: Record<string, unknown>; products(): Product[]; notice(): { severity: string; text: string } | null; formError(): string | null; errors(): Record<string, string>;
};

function open(permissions: string[], items: Product[] = [product()]) {
  const ctrl = setup(permissions);
  const f = TestBed.createComponent(Products);
  f.detectChanges();
  url(ctrl, '/catalog/products').flush({ items, total: items.length });
  url(ctrl, '/master/product-lines').flush(lines);
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp };
}

describe('validateProduct', () => {
  it('accepts a valid product', () => expect(validateProduct(valid)).toEqual({}));
  it('needs code, line and both names', () => {
    expect(validateProduct({ ...valid, code: ' ', lineId: '', nameEn: '', nameAr: '' })).toEqual({
      code: 'products.err.codeRequired', lineId: 'products.err.lineRequired', nameEn: 'products.err.nameRequired', nameAr: 'products.err.nameRequired',
    });
  });
  it('checks prices, discount and lengths like the server', () => {
    expect(validateProduct({ ...valid, pharmacyPrice: -1, publicPrice: 1.234 })).toEqual({ pharmacyPrice: 'products.err.price', publicPrice: 'products.err.price' });
    expect(validateProduct({ ...valid, productDiscountPct: 101 })).toEqual({ productDiscountPct: 'products.err.discount' });
    expect(validateProduct({ ...valid, code: 'x'.repeat(41) })).toEqual({ code: 'products.err.codeLong' });
    expect(validateProduct({ ...valid, dose: 'x'.repeat(101) })).toEqual({ dose: 'products.err.short' });
    expect(validateProduct({ ...valid, useAr: 'x'.repeat(4001) })).toEqual({ texts: 'products.err.long' });
  });
});

describe('Products screen', () => {
  it('shows the list with the Pre-order tag taken from the server', () => {
    const { el } = open(['catalog.manage'], [product(), product({ id: 'p2', code: 'P2', preOrder: true })]);
    expect(el.querySelectorAll('[data-testid="product-row"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="tag-preorder"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="tag-instock"]').length).toBe(1);
  });

  it('gates the controls by permission: manage edits, availability switches, a viewer does neither', () => {
    const manager = open(['catalog.manage']);
    expect(manager.el.querySelector('[data-testid="add-product"]')).not.toBeNull();
    expect(manager.el.querySelector('[data-testid="edit-product"]')).not.toBeNull();
    expect(manager.el.querySelector('[data-testid="availability"]')).toBeNull();
    TestBed.resetTestingModule();

    const warehouse = open(['catalog.availability']);
    expect(warehouse.el.querySelector('[data-testid="add-product"]')).toBeNull();
    expect(warehouse.el.querySelector('[data-testid="edit-product"]')).toBeNull();
    expect(warehouse.el.querySelector('[data-testid="availability"]')).not.toBeNull();
  });

  it('only asks for inactive products when the user manages the catalog', () => {
    const ctrl = setup(['catalog.availability']);
    const f = TestBed.createComponent(Products);
    (f.componentInstance as unknown as { includeInactive: boolean }).includeInactive = true;
    f.detectChanges();
    const req = url(ctrl, '/catalog/products');
    expect(req.request.params.has('includeInactive')).toBe(false);
    req.flush({ items: [], total: 0 });
    url(ctrl, '/master/product-lines').flush([]);
  });

  it('sends a valid new product and reloads', () => {
    const { ctrl, cmp } = open(['catalog.manage'], []);
    cmp.openForm(null);
    Object.assign(cmp.form, { code: ' N1 ', lineId: 'l1', nameEn: 'New', nameAr: 'جديد', pharmacyPrice: 10, publicPrice: 12 });
    cmp.saveForm();
    const post = url(ctrl, '/admin/products');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toMatchObject({ code: 'N1', nameEn: 'New', nameAr: 'جديد', lineId: 'l1', pharmacyPrice: 10 });
    post.flush(product({ code: 'N1' }));
    url(ctrl, '/catalog/products').flush({ items: [product({ code: 'N1' })], total: 1 });
    expect(cmp.notice()?.severity).toBe('success');
  });

  it('does not send an invalid form', () => {
    const { ctrl, cmp } = open(['catalog.manage']);
    cmp.openForm(null);
    cmp.saveForm();
    ctrl.expectNone((r) => r.method === 'POST');
    expect(Object.keys(cmp.errors())).toEqual(expect.arrayContaining(['code', 'lineId', 'nameEn', 'nameAr']));
  });

  it('edits with PUT without the availability fields and shows a duplicate-code conflict', () => {
    const { ctrl, cmp } = open(['catalog.manage']);
    cmp.openForm(cmp.products()[0]);
    expect(cmp.form['code']).toBe('P1');
    expect(cmp.form['availabilityOverride']).toBeUndefined();
    expect(cmp.form['preOrder']).toBeUndefined();
    cmp.form['nameEn'] = 'Renamed';
    cmp.saveForm();
    const put = url(ctrl, '/admin/products/p1');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.nameEn).toBe('Renamed');
    put.flush({ error: 'This code is already used by another product' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.formError()).toBe('This code is already used by another product');
  });

  it('switches availability and shows the new server-derived Pre-order state', () => {
    const { ctrl, f, el, cmp } = open(['catalog.availability']);
    cmp.setAvailability(cmp.products()[0], 'unavailable');
    const put = url(ctrl, '/admin/products/p1/availability');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ value: 'unavailable' });
    put.flush(product({ availabilityOverride: 'unavailable', preOrder: true }));
    f.detectChanges();
    expect(cmp.products()[0].preOrder).toBe(true);
    expect(el.querySelector('[data-testid="tag-preorder"]')).not.toBeNull();
  });

  it('keeps the old availability and reports the error when the server refuses', () => {
    const { ctrl, cmp } = open(['catalog.availability']);
    cmp.setAvailability(cmp.products()[0], 'unavailable');
    url(ctrl, '/availability').flush({ error: 'x' }, { status: 403, statusText: 'Forbidden' });
    expect(cmp.products()[0].availabilityOverride).toBe('auto');
    expect(cmp.notice()?.severity).toBe('error');
  });
});
