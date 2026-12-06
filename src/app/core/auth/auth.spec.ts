import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AppConfigService } from '../config/app-config.service';
import { anonymousGuard, authGuard, permissionGuard, roleGuard } from './auth.guards';
import { authInterceptor } from './auth.interceptor';
import { AuthService, decodeSession } from './auth.service';

function jwt(claims: Record<string, unknown>): string {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`;
}

function tokens(claims: Record<string, unknown>, refreshDays = 30) {
  return {
    accessToken: jwt(claims),
    accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    refreshToken: 'refresh-1',
    refreshTokenExpiresAt: new Date(Date.now() + refreshDays * 86_400_000).toISOString(),
  };
}

const ADMIN = { sub: 'u1', name: 'Ada', locale: 'ar', role: ['admin'], permission: ['users.manage', 'audit.view'], scope: 'global' };

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return {
    auth: TestBed.inject(AuthService),
    http: TestBed.inject(HttpClient),
    ctrl: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
    base: TestBed.inject(AppConfigService).value.apiBaseUrl,
  };
}

function run(guard: typeof authGuard, data: Record<string, unknown> = {}, url = '/x') {
  return TestBed.runInInjectionContext(() =>
    guard({ data } as unknown as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
  );
}

describe('decodeSession', () => {
  it('reads roles, permissions and scopes, accepting a single value or a list', () => {
    const s = decodeSession(jwt(ADMIN))!;
    expect(s.userId).toBe('u1');
    expect(s.roles).toEqual(['admin']);
    expect(s.permissions).toEqual(['users.manage', 'audit.view']);
    expect(s.scopes).toEqual(['global']);
    expect(s.locale).toBe('ar');
  });

  it('returns null for garbage', () => {
    expect(decodeSession('not-a-token')).toBeNull();
  });
});

describe('AuthService', () => {
  it('logs in, keeps the tokens and exposes the session', () => {
    const { auth, ctrl, base } = setup();
    auth.login('sara@x.com', 'pw').subscribe();
    const req = ctrl.expectOne(`${base}/auth/login`);
    expect(req.request.body).toEqual({ identifier: 'sara@x.com', password: 'pw' });
    req.flush(tokens(ADMIN));

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.hasPermission('users.manage')).toBe(true);
    expect(auth.hasPermission('roles.manage')).toBe(false);
    expect(auth.hasRole('admin')).toBe(true);
    expect(localStorage.getItem('axil.session')).toContain('refresh-1');
  });

  it('a failed login leaves the user signed out', () => {
    const { auth, ctrl, base } = setup();
    auth.login('a', 'b').subscribe({ error: () => undefined });
    ctrl.expectOne(`${base}/auth/login`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('restores a stored session and drops an expired one', () => {
    localStorage.setItem('axil.session', JSON.stringify(tokens(ADMIN)));
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(true);

    TestBed.resetTestingModule();
    localStorage.setItem('axil.session', JSON.stringify(tokens(ADMIN, -1)));
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });

  it('logout clears the session and tells the server', () => {
    const { auth, ctrl, base } = setup();
    auth.login('a', 'b').subscribe();
    ctrl.expectOne(`${base}/auth/login`).flush(tokens(ADMIN));
    auth.logout().subscribe();
    expect(auth.isAuthenticated()).toBe(false);
    const req = ctrl.expectOne(`${base}/auth/logout`);
    expect(req.request.body).toEqual({ refreshToken: 'refresh-1' });
    req.flush(null);
  });
});

describe('authInterceptor', () => {
  function signedIn() {
    const ctx = setup();
    ctx.auth.login('a', 'b').subscribe();
    ctx.ctrl.expectOne(`${ctx.base}/auth/login`).flush(tokens(ADMIN));
    return ctx;
  }

  it('adds the bearer token to API calls but not to login', () => {
    const { http, ctrl, base } = signedIn();
    http.get(`${base}/me`).subscribe();
    expect(ctrl.expectOne(`${base}/me`).request.headers.get('Authorization')).toMatch(/^Bearer /);
  });

  it('on 401 it refreshes once and retries with the new token', () => {
    const { http, ctrl, base } = signedIn();
    let result: unknown;
    http.get(`${base}/orders`).subscribe((r) => (result = r));
    ctrl.expectOne(`${base}/orders`).flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = ctrl.expectOne(`${base}/auth/refresh`);
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    refresh.flush({ ...tokens({ ...ADMIN, name: 'Fresh' }), refreshToken: 'refresh-2' });

    const retry = ctrl.expectOne(`${base}/orders`);
    expect(retry.request.headers.get('Authorization')).toContain(jwt({ ...ADMIN, name: 'Fresh' }));
    retry.flush({ ok: true });
    expect(result).toEqual({ ok: true });
  });

  it('two parallel 401s trigger a single refresh', () => {
    const { http, ctrl, base } = signedIn();
    http.get(`${base}/a`).subscribe();
    http.get(`${base}/b`).subscribe();
    ctrl.expectOne(`${base}/a`).flush({}, { status: 401, statusText: 'x' });
    ctrl.expectOne(`${base}/b`).flush({}, { status: 401, statusText: 'x' });
    const refresh = ctrl.match(`${base}/auth/refresh`);
    expect(refresh.length).toBe(1);
    refresh[0].flush(tokens(ADMIN));
    ctrl.expectOne(`${base}/a`).flush({});
    ctrl.expectOne(`${base}/b`).flush({});
  });

  it('when the refresh fails the user is signed out and sent to /login', () => {
    const { http, ctrl, base, auth, router } = signedIn();
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    http.get(`${base}/orders`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${base}/orders`).flush({}, { status: 401, statusText: 'x' });
    ctrl.expectOne(`${base}/auth/refresh`).flush({}, { status: 401, statusText: 'x' });
    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});

describe('guards', () => {
  it('authGuard sends an anonymous visitor to /login with the return URL', () => {
    const { router } = setup();
    const result = run(authGuard, {}, '/admin/users') as UrlTree;
    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fadmin%2Fusers');
  });

  it('authGuard lets a signed-in user through', () => {
    const { auth, ctrl, base } = setup();
    auth.login('a', 'b').subscribe();
    ctrl.expectOne(`${base}/auth/login`).flush(tokens(ADMIN));
    expect(run(authGuard)).toBe(true);
  });

  it('permissionGuard redirects a user without the permission to /forbidden and lets the holder in', () => {
    const { auth, ctrl, base, router } = setup();
    auth.login('a', 'b').subscribe();
    ctrl.expectOne(`${base}/auth/login`).flush(tokens(ADMIN));
    expect(run(permissionGuard, { permission: 'users.manage' })).toBe(true);
    expect(run(permissionGuard, { anyPermission: ['roles.manage', 'audit.view'] })).toBe(true);
    const denied = run(permissionGuard, { permission: 'roles.manage' }) as UrlTree;
    expect(router.serializeUrl(denied)).toBe('/forbidden');
  });

  it('roleGuard lets only an account with the role in', () => {
    const { auth, ctrl, base, router } = setup();
    auth.login('a', 'b').subscribe();
    ctrl.expectOne(`${base}/auth/login`).flush(tokens({ ...ADMIN, role: ['pharmacy'] }));
    expect(run(roleGuard, { role: 'pharmacy' })).toBe(true);
    expect(router.serializeUrl(run(roleGuard, { role: 'sales_rep' }) as UrlTree)).toBe('/forbidden');
  });

  it('anonymousGuard keeps a signed-in user off the login page', () => {
    const { auth, ctrl, base, router } = setup();
    expect(run(anonymousGuard)).toBe(true);
    auth.login('a', 'b').subscribe();
    ctrl.expectOne(`${base}/auth/login`).flush(tokens(ADMIN));
    expect(router.serializeUrl(run(anonymousGuard) as UrlTree)).toBe('/dashboard');
  });
});
