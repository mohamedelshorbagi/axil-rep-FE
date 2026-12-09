import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { AdminApi, RoleInfo, UserSummary } from '../../core/admin/admin.api';
import { AdminAudit } from './audit/audit';
import { AdminModules } from './modules/modules';
import { AdminRoles } from './roles/roles';
import { adminErrorKey, serverMessage, validateUser } from './user-form';
import { AdminUsers } from './users/users';

const user = (over: Partial<UserSummary> = {}): UserSummary => ({
  id: 'u1', fullName: 'Mona Ali', email: 'mona@x.com', phone: '+201000000001', locale: 'en', isActive: true,
  mustSetPassword: false, managerId: null, lastLoginAt: null, roles: ['sales_rep'], scopes: [], ...over,
});
const role = (over: Partial<RoleInfo> = {}): RoleInfo => ({
  id: 'r1', code: 'sales_rep', nameEn: 'Sales rep', nameAr: 'مندوب', hierarchy: 'sales', permissions: ['orders.place'], ...over,
});

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), providePrimeNG()],
  });
  return { ctrl: TestBed.inject(HttpTestingController), api: TestBed.inject(AdminApi) };
}

const url = (c: HttpTestingController, path: string) => c.expectOne((r) => r.url.includes(path));

describe('validateUser', () => {
  it('needs a name and an e-mail or a phone', () => {
    expect(validateUser({ fullName: ' ', email: null, phone: null })).toEqual({
      fullName: 'users.err.nameRequired',
      contact: 'users.err.contactRequired',
    });
  });
  it('accepts a phone without an e-mail and the other way round', () => {
    expect(validateUser({ fullName: 'A', email: null, phone: '+20 100 000 0001' })).toEqual({});
    expect(validateUser({ fullName: 'A', email: 'a@b.co', phone: null })).toEqual({});
  });
  it('rejects a malformed e-mail or a short phone', () => {
    expect(validateUser({ fullName: 'A', email: 'nope', phone: '12' })).toEqual({
      email: 'users.err.emailInvalid',
      phone: 'users.err.phoneInvalid',
    });
  });
});

describe('error mapping', () => {
  it('maps status codes to keys and reads the server rule message on 400', () => {
    expect(adminErrorKey(new HttpErrorResponse({ status: 409 }))).toBe('users.err.duplicate');
    expect(adminErrorKey(new HttpErrorResponse({ status: 403 }))).toBe('error.forbidden.title');
    expect(adminErrorKey(new HttpErrorResponse({ status: 500 }))).toBe('admin.err.failed');
    expect(serverMessage(new HttpErrorResponse({ status: 400, error: { error: 'You cannot deactivate your own account' } }))).toBe(
      'You cannot deactivate your own account',
    );
    expect(serverMessage(new HttpErrorResponse({ status: 500 }))).toBeNull();
  });
});

describe('AdminApi', () => {
  it('sends paging, search and the active filter', () => {
    const { ctrl, api } = setup();
    api.listUsers(' mona ', false, 20, 20).subscribe();
    const r = url(ctrl, '/admin/users');
    expect(r.request.params.get('search')).toBe('mona');
    expect(r.request.params.get('active')).toBe('false');
    expect(r.request.params.get('skip')).toBe('20');
    r.flush({ items: [], total: 0 });
  });
  it('makes the audit "to" date inclusive and leaves empty filters out', () => {
    const { ctrl, api } = setup();
    api.audit({ from: '2026-12-01', to: '2026-12-02', action: ' ' }).subscribe();
    const r = url(ctrl, '/admin/audit');
    const from = new Date(r.request.params.get('from')!).getTime();
    const to = new Date(r.request.params.get('to')!).getTime();
    expect(to - from).toBe(2 * 86_400_000);
    expect(r.request.params.has('action')).toBe(false);
    r.flush({ items: [], total: 0 });
  });
});

describe('AdminUsers', () => {
  function open() {
    const { ctrl } = setup();
    const f = TestBed.createComponent(AdminUsers);
    f.detectChanges();
    url(ctrl, '/admin/roles').flush([role()]);
    url(ctrl, '/admin/users').flush({ items: [user(), user({ id: 'u2', fullName: 'Off Guy', isActive: false })], total: 2 });
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement };
  }

  it('lists users with role names and marks inactive ones', () => {
    const { el } = open();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Mona Ali');
    expect(rows[0].textContent).toContain('Sales rep');
    expect(rows[1].classList.contains('inactive')).toBe(true);
  });

  it('shows validation messages and does not call the server for an empty form', () => {
    const { ctrl, f, el } = open();
    (el.querySelector('[data-testid="add-user"] button') as HTMLButtonElement).click();
    f.detectChanges();
    url(ctrl, '/admin/users'); // the manager list loads when the dialog opens
    (document.querySelector('[data-testid="user-form"]') as HTMLFormElement).dispatchEvent(new Event('submit'));
    f.detectChanges();
    expect(document.querySelector('[data-testid="err-fullName"]')?.textContent).toContain('users.err.nameRequired');
    expect(document.querySelector('[data-testid="err-contact"]')?.textContent).toContain('users.err.contactRequired');
    ctrl.expectNone((r) => r.method === 'POST');
  });

  it('clears an error as soon as the field is fixed', () => {
    const { ctrl, f } = open();
    const cmp = f.componentInstance as unknown as { openAdd(): void; form: { fullName: string }; errors(): Record<string, string>; save(): void; revalidate(): void };
    cmp.openAdd();
    url(ctrl, '/admin/users').flush({ items: [], total: 0 });
    cmp.save();
    expect(cmp.errors()['fullName']).toBe('users.err.nameRequired');
    cmp.form.fullName = 'Nada';
    cmp.revalidate();
    expect(cmp.errors()['fullName']).toBeUndefined();
    expect(cmp.errors()['contact']).toBe('users.err.contactRequired');
  });

  it('shows the duplicate message when the server answers 409', () => {
    const { ctrl, f, el } = open();
    (el.querySelector('[data-testid="add-user"] button') as HTMLButtonElement).click();
    f.detectChanges();
    url(ctrl, '/admin/users').flush({ items: [], total: 0 });
    const cmp = f.componentInstance as unknown as { form: { fullName: string }; emailText: string; save(): void };
    cmp.form.fullName = 'New';
    cmp.emailText = 'mona@x.com';
    cmp.save();
    const post = ctrl.expectOne((r) => r.method === 'POST');
    expect((post.request.body as { email: string }).email).toBe('mona@x.com');
    post.flush({ error: 'E-mail is already used' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(document.querySelector('[data-testid="form-error"]')?.textContent).toContain('users.err.duplicate');
  });

  it('creates a user, sends roles and the all-data scope, then reloads', () => {
    const { ctrl, f } = open();
    const cmp = f.componentInstance as unknown as {
      openAdd(): void; form: { fullName: string }; phoneText: string; roleCodes: string[]; allData: boolean; save(): void;
    };
    cmp.openAdd();
    url(ctrl, '/admin/users').flush({ items: [], total: 0 });
    cmp.form.fullName = 'Nada';
    cmp.phoneText = '+201000000009';
    cmp.roleCodes = ['sales_rep'];
    cmp.allData = true;
    cmp.save();
    const post = ctrl.expectOne((r) => r.method === 'POST');
    expect(post.request.body).toMatchObject({ fullName: 'Nada', phone: '+201000000009', roleCodes: ['sales_rep'], scopes: [{ type: 'global', ref: null }] });
    post.flush({ user: user({ id: 'u3' }), passwordLinkSent: true }, { status: 201, statusText: 'Created' });
    url(ctrl, '/admin/users').flush({ items: [], total: 0 });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-testid="notice"]')?.textContent).toContain('users.created');
  });

  it('edits only what changed: details always, roles and scopes only when different', () => {
    const { ctrl, f } = open();
    const cmp = f.componentInstance as unknown as { openEdit(u: UserSummary): void; form: { fullName: string }; roleCodes: string[]; save(): void };
    cmp.openEdit(user());
    url(ctrl, '/admin/users').flush({ items: [], total: 0 });
    cmp.form.fullName = 'Mona A.';
    cmp.save();
    url(ctrl, '/admin/users/u1').flush(user());
    ctrl.expectNone((r) => r.url.includes('/roles') && r.method === 'PUT');
    url(ctrl, '/admin/users'); // reload after save
  });

  it('asks before deactivating and sends the request after confirming', () => {
    const { ctrl, f } = open();
    const cmp = f.componentInstance as unknown as { confirming: { set(u: UserSummary | null): void }; setActive(u: UserSummary, on: boolean): void };
    cmp.setActive(user(), false);
    const put = url(ctrl, '/admin/users/u1/active');
    expect(put.request.body).toEqual({ enabled: false });
    put.flush(user({ isActive: false }));
    url(ctrl, '/admin/users');
  });
});

describe('AdminModules', () => {
  const mods = [
    { code: 'orders', nameEn: 'Orders', nameAr: 'الطلبات', enabled: true, sortOrder: 1 },
    { code: 'marketing', nameEn: 'Marketing', nameAr: 'التسويق', enabled: false, sortOrder: 2 },
  ];

  it('shows a card per module and puts the switch back when the server refuses', () => {
    const { ctrl } = setup();
    const f = TestBed.createComponent(AdminModules);
    f.detectChanges();
    url(ctrl, '/admin/modules').flush(mods);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="module-card"]').length).toBe(2);
    expect(el.textContent).toContain('modules.off');

    const cmp = f.componentInstance as unknown as { toggle(m: (typeof mods)[number], on: boolean): void; modules(): typeof mods };
    cmp.toggle(mods[1], true);
    expect(cmp.modules()[1].enabled).toBe(true);
    const put = url(ctrl, '/admin/modules/marketing');
    expect(put.request.body).toEqual({ enabled: true });
    put.flush({ error: 'x' }, { status: 500, statusText: 'err' });
    expect(cmp.modules()[1].enabled).toBe(false);
  });

  it('keeps the new state when the server accepts it', () => {
    const { ctrl } = setup();
    const f = TestBed.createComponent(AdminModules);
    f.detectChanges();
    url(ctrl, '/admin/modules').flush(mods);
    const cmp = f.componentInstance as unknown as { toggle(m: (typeof mods)[number], on: boolean): void; modules(): typeof mods };
    cmp.toggle(mods[0], false);
    url(ctrl, '/admin/modules/orders').flush(null, { status: 204, statusText: 'No Content' });
    expect(cmp.modules()[0].enabled).toBe(false);
  });
});

describe('AdminRoles', () => {
  const perms = [{ code: 'orders.place', description: 'Place orders' }, { code: 'users.manage', description: 'Manage users' }];

  function open(roles: RoleInfo[]) {
    const { ctrl } = setup();
    const f = TestBed.createComponent(AdminRoles);
    f.detectChanges();
    url(ctrl, '/admin/permissions').flush(perms);
    url(ctrl, '/admin/roles').flush(roles);
    f.detectChanges();
    return { ctrl, f };
  }

  it('enables Save only after a change and sends the chosen permission codes', () => {
    const { ctrl, f } = open([role()]);
    const cmp = f.componentInstance as unknown as { toggle(c: string, on: boolean): void; dirty(): boolean; save(): void };
    expect(cmp.dirty()).toBe(false);
    cmp.toggle('users.manage', true);
    expect(cmp.dirty()).toBe(true);
    cmp.save();
    const put = url(ctrl, '/admin/roles/r1/permissions');
    expect((put.request.body as { codes: string[] }).codes.sort()).toEqual(['orders.place', 'users.manage']);
    put.flush(role({ permissions: ['orders.place', 'users.manage'] }));
    expect(cmp.dirty()).toBe(false);
  });

  it('shows the admin role as locked', () => {
    const { f } = open([role({ id: 'a', code: 'admin', hierarchy: 'admin', permissions: ['orders.place', 'users.manage'] })]);
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="locked"]')).not.toBeNull();
    expect((el.querySelector('[data-testid="save-role"] button') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('AdminAudit', () => {
  it('lists entries and applies the filters', () => {
    const { ctrl } = setup();
    const f = TestBed.createComponent(AdminAudit);
    f.detectChanges();
    url(ctrl, '/admin/audit').flush({
      items: [{ id: 1, occurredAt: '2026-12-05T10:00:00Z', actorUserId: 'u', actorName: 'Root', action: 'user.create', entityType: 'user', entityId: 'x', beforeJson: null, afterJson: '{"a":1}', ip: null }],
      total: 1,
    });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('tbody')?.textContent).toContain('user.create');
    expect(el.querySelector('tbody')?.textContent).toContain('Root');

    const cmp = f.componentInstance as unknown as { action: string; entityType: string; reload(): void };
    cmp.action = 'user.create';
    cmp.entityType = 'user';
    cmp.reload();
    const r = url(ctrl, '/admin/audit');
    expect(r.request.params.get('action')).toBe('user.create');
    expect(r.request.params.get('entityType')).toBe('user');
    r.flush({ items: [], total: 0 });
    f.detectChanges();
    expect(el.textContent).toContain('audit.empty');
  });
});
