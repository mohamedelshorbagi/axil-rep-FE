import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Button } from 'primeng/button';
import { filter, interval, merge, startWith } from 'rxjs';
import { Icon } from '../../shared/icon';
import { AuthService } from '../auth/auth.service';
import { AppConfigService } from '../config/app-config.service';
import { I18nService } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { NotificationsApi } from '../notifications/notifications.api';
import { WebPush } from '../notifications/web-push.service';
import { GlobalSearch } from './global-search';
import { MENU, MenuGroup, MenuItem, visibleMenu } from './menu';
import { NotificationBell } from './notification-bell';
import { SettingsPanel } from './settings-panel';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button, Icon, TPipe, GlobalSearch, NotificationBell, SettingsPanel],
  template: `
    <aside class="side">
      <div class="brand">
        @if (config.logoUrl) {
          <img [src]="config.logoUrl" [alt]="config.companyName" class="logo" />
        } @else {
          <span class="mark" aria-hidden="true"><app-icon name="plus" /></span>
        }
        <span class="company">{{ config.companyName }}</span>
      </div>
      <div class="who">
        <span class="av" aria-hidden="true">{{ initials() }}</span>
        <span class="user">{{ auth.session()?.name }}@if (auth.hasRole('medical_rep')) {<small class="role">{{ 'role.medical_rep' | t }}</small>}</span>
      </div>
      <nav class="nav" aria-label="Main">
        @for (g of groups(); track g.group) {
          <div class="ngroup">
            <small>{{ 'nav.group.' + g.group | t }}</small>
            @for (item of g.items; track item.route) {
              <a class="nav-item" [routerLink]="item.route" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: item.route === '/notifications' }">
                <app-icon [name]="item.icon ?? 'dashboard'" />
                <span>{{ item.labelKey | t }}</span>
                @if (item.route === '/notifications' && notifications.unread() > 0) {
                  <span class="badge" data-testid="unread-badge">{{ notifications.unread() > 99 ? '99+' : notifications.unread() }}</span>
                }
              </a>
            }
          </div>
        }
      </nav>
      <div class="foot">
        <button type="button" class="nav-item" (click)="settingsOpen.set(true)" data-testid="settings-link"><app-icon name="settings" /><span>{{ 'settings.title' | t }}</span></button>
        <p-button [label]="'common.logout' | t" severity="secondary" variant="text" size="small" (onClick)="logout()" data-testid="logout" />
      </div>
    </aside>
    <div class="main">
      <header class="top">
        <nav class="crumb" aria-label="Breadcrumb" data-testid="crumb">
          @if (here(); as page) {
            <a [routerLink]="groupRoute()" data-testid="crumb-group">{{ 'nav.group.' + (page.group ?? 'overview') | t }}</a>
            <app-icon name="right" class="flip" />
            <a [routerLink]="page.route" [class.current]="!below()" [attr.aria-current]="below() ? null : 'page'" data-testid="crumb-page">{{ page.labelKey | t }}</a>
            @if (below()) {
              <app-icon name="right" class="flip" />
              <span class="current" aria-current="page" data-testid="crumb-detail">{{ 'crumb.detail' | t }}</span>
            }
          }
        </nav>
        <app-global-search [menu]="menu()" />
        <app-notification-bell />
        <button type="button" class="iconbtn" [attr.aria-label]="'settings.title' | t" (click)="settingsOpen.set(true)" data-testid="settings-button"><app-icon name="settings" /></button>
      </header>
      <main class="content app-content"><router-outlet /></main>
    </div>
    <app-settings-panel [(open)]="settingsOpen" />
  `,
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  private readonly push = inject(WebPush);
  protected readonly i18n = inject(I18nService);
  private readonly appConfig = inject(AppConfigService);
  protected readonly config = this.appConfig.value;
  private readonly router = inject(Router);
  protected readonly notifications = inject(NotificationsApi);

  protected readonly settingsOpen = signal(false);
  private readonly url = signal(this.router.url);

  constructor() {
    // The badge is re-read on every page change and once a minute.
    const destroyed = inject(DestroyRef);
    merge(this.router.events.pipe(filter((e) => e instanceof NavigationEnd)), interval(60_000))
      .pipe(startWith(null), takeUntilDestroyed(destroyed))
      .subscribe(() => {
        this.url.set(this.router.url);
        this.notifications.refreshUnread();
      });
  }

  /** The menu item of the current page: the one whose route is the longest match. */
  protected readonly here = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return this.menu()
      .filter((m) => path === m.route || path.startsWith(`${m.route}/`))
      .sort((a, b) => b.route.length - a.route.length)[0];
  });

  /** A heading has no page of its own: it opens the first screen the user has under it. */
  protected readonly groupRoute = computed(() => {
    const group = this.here()?.group ?? 'overview';
    return this.menu().find((m) => (m.group ?? 'overview') === group)?.route;
  });

  /** True on a page below a menu screen, such as one weekly plan. */
  protected readonly below = computed(() => {
    const route = this.here()?.route;
    return !!route && this.url().split(/[?#]/)[0] !== route;
  });

  protected readonly menu = computed(() => visibleMenu(MENU, (p) => this.auth.hasPermission(p), (m) => this.appConfig.moduleEnabled(m), (r) => this.auth.hasRole(r)));

  /** The visible items under their headings, in the order the headings first appear. */
  protected readonly groups = computed(() => {
    const byGroup = new Map<MenuGroup, MenuItem[]>();
    for (const item of this.menu()) byGroup.set(item.group ?? 'overview', [...(byGroup.get(item.group ?? 'overview') ?? []), item]);
    return [...byGroup].map(([group, items]) => ({ group, items }));
  });

  protected readonly initials = computed(() =>
    (this.auth.session()?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(),
  );

  protected logout(): void {
    const leave = () => void this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
    if (!this.push.supported) {
      leave();
      return;
    }
    // a shared browser must not keep receiving this user's messages; never hold the sign-out for more than a moment
    void Promise.race([this.push.disable().catch(() => undefined), new Promise((done) => setTimeout(done, 3000))]).then(leave);
  }
}
