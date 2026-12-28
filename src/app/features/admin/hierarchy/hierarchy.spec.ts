import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { HierarchyMember } from '../../../core/admin/admin.api';
import { AdminHierarchy } from './hierarchy';
import { TreeNode, buildTree, eligibleManagers } from './hierarchy-tree';

const person = (id: string, role: string, managerId: string | null = null, isActive = true): HierarchyMember => ({
  id, fullName: id, roles: [role], managerId, isActive,
});

const people = [
  person('admin', 'admin'),
  person('bu', 'bu_manager', 'admin'),
  person('am', 'area_manager', 'bu'),
  person('dm', 'district_manager', 'am'),
  person('rep', 'medical_rep', 'dm'),
  person('skipped', 'medical_rep', 'am'),
  person('sm', 'sales_manager', 'admin'),
  person('sup', 'sales_supervisor', 'sm'),
  person('tele', 'tele_sales', 'sup'),
  person('sales', 'sales_rep'),
  person('off', 'sales_supervisor', 'sm', false),
];

const ids = (nodes: TreeNode[]): unknown[] => nodes.map((n) => (n.children.length ? [n.member.id, ids(n.children)] : n.member.id));

describe('hierarchy tree', () => {
  it('builds each tree under the admin and lists wrong or missing managers apart', () => {
    const medical = buildTree('medical', people);
    expect(ids(medical.roots)).toEqual([['admin', [['bu', [['am', [['dm', ['rep']]]]]]]]]);
    expect(ids(medical.unplaced)).toEqual(['skipped']);
    const sales = buildTree('sales', people);
    expect(ids(sales.roots)).toEqual([['admin', [['sm', [['sup', ['tele']], 'off']]]]]);
    expect(ids(sales.unplaced)).toEqual(['sales']);
  });

  it('offers only active managers one level up', () => {
    expect(eligibleManagers(people[9], people).map((m) => m.id)).toEqual(['sup']);
    expect(eligibleManagers(people[5], people).map((m) => m.id)).toEqual(['dm']);
  });

  it('survives a reporting loop in older data', () => {
    const a = { ...person('a', 'sales_manager', 'b'), roles: ['sales_manager', 'sales_supervisor'] };
    const b = { ...person('b', 'sales_manager', 'a'), roles: ['sales_manager', 'sales_supervisor'] };
    expect(() => buildTree('sales', [a, b])).not.toThrow();
  });
});

describe('AdminHierarchy', () => {
  it('shows both trees and sends the new manager', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminHierarchy);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/admin/hierarchy')).flush(people);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="tree-medical"]')?.textContent).toContain('rep');
    expect(el.querySelector('[data-testid="unplaced-sales"]')?.textContent).toContain('sales');

    const cmp = f.componentInstance as unknown as { openChange(m: HierarchyMember): void; managerId: string | null; save(): void };
    cmp.openChange(people[9]);
    cmp.managerId = 'sup';
    cmp.save();
    const put = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/admin/hierarchy/sales/manager'));
    expect(put.request.body).toEqual({ managerId: 'sup' });
  });
});
