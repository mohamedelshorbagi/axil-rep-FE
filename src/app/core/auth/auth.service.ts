import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { TokenPair, TokenStorage } from './token-storage';

/** What the access token says about the signed-in user. Roles, permissions and scopes come from the server's claims. */
export interface Session {
  userId: string;
  name: string;
  locale: string;
  roles: string[];
  permissions: string[];
  scopes: string[];
}

function toArray(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

export function decodeSession(accessToken: string): Session | null {
  try {
    const payload = accessToken.split('.')[1];
    const json = decodeURIComponent(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const c = JSON.parse(json) as Record<string, unknown>;
    return {
      userId: String(c['sub'] ?? ''),
      name: String(c['name'] ?? ''),
      locale: String(c['locale'] ?? 'en'),
      roles: toArray(c['role']),
      permissions: toArray(c['permission']),
      scopes: toArray(c['scope']),
    };
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly storage = inject(TokenStorage);

  private readonly tokens = signal<TokenPair | null>(this.restore());
  private refreshing$?: Observable<string>;

  readonly session = computed(() => {
    const t = this.tokens();
    return t ? decodeSession(t.accessToken) : null;
  });
  readonly isAuthenticated = computed(() => this.session() !== null);

  get accessToken(): string | null {
    return this.tokens()?.accessToken ?? null;
  }

  hasPermission(permission: string): boolean {
    return this.session()?.permissions.includes(permission) ?? false;
  }

  hasAnyPermission(permissions: readonly string[]): boolean {
    return permissions.some((p) => this.hasPermission(p));
  }

  hasRole(role: string): boolean {
    return this.session()?.roles.includes(role) ?? false;
  }

  login(identifier: string, password: string): Observable<void> {
    return this.http
      .post<TokenPair>(`${this.config.value.apiBaseUrl}/auth/login`, { identifier, password })
      .pipe(
        tap((t) => this.store(t)),
        map(() => undefined),
      );
  }

  /** One refresh at a time: parallel 401s share the same request. */
  refresh(): Observable<string> {
    const current = this.tokens();
    if (!current) return throwError(() => new Error('no session'));
    if (!this.refreshing$) {
      this.refreshing$ = this.http
        .post<TokenPair>(`${this.config.value.apiBaseUrl}/auth/refresh`, { refreshToken: current.refreshToken })
        .pipe(
          tap((t) => this.store(t)),
          map((t) => t.accessToken),
          catchError((e) => {
            this.clear();
            return throwError(() => e);
          }),
          finalize(() => (this.refreshing$ = undefined)),
          shareReplay({ bufferSize: 1, refCount: true }),
        );
    }
    return this.refreshing$;
  }

  logout(): Observable<void> {
    const current = this.tokens();
    this.clear();
    if (!current) return of(undefined);
    return this.http
      .post<void>(`${this.config.value.apiBaseUrl}/auth/logout`, { refreshToken: current.refreshToken })
      .pipe(
        catchError(() => of(undefined)),
        map(() => undefined),
      );
  }

  clear(): void {
    this.storage.clear();
    this.tokens.set(null);
  }

  private store(t: TokenPair): void {
    this.storage.write(t);
    this.tokens.set(t);
  }

  private restore(): TokenPair | null {
    const t = this.storage.read();
    if (!t || new Date(t.refreshTokenExpiresAt).getTime() <= Date.now()) {
      this.storage.clear();
      return null;
    }
    return t;
  }
}
