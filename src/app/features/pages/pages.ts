import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { MENU, visibleMenu } from '../../core/layout/menu';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Icon, TPipe],
  template: `
    <header class="page-head">
      <h1>{{ 'dashboard.welcome' | t }}, {{ auth.session()?.name }}</h1>
      <p class="muted">{{ 'dashboard.pick' | t }}</p>
    </header>
    <div class="tiles">
      @for (item of links(); track item.route) {
        <a class="tile" [routerLink]="item.route">
          <span class="ico"><app-icon [name]="item.icon ?? 'dashboard'" /></span>
          <span>{{ item.labelKey | t }}</span>
        </a>
      }
    </div>
  `,
  styles: `
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.9rem; }
    .tile { display: flex; align-items: center; gap: 0.75rem; padding: 1rem 1.1rem; background: var(--surf); border: 1px solid var(--line); border-radius: 14px; color: inherit; text-decoration: none; font-weight: 500; }
    .tile:hover { border-color: var(--p6); }
    .ico { display: grid; place-items: center; inline-size: 2.4rem; block-size: 2.4rem; border-radius: 10px; background: var(--p0); color: var(--p8); }
  `,
})
export class Dashboard {
  protected readonly auth = inject(AuthService);
  private readonly config = inject(AppConfigService);

  /** The same destinations the sidebar offers this user. */
  protected readonly links = computed(() =>
    visibleMenu(MENU, (p) => this.auth.hasPermission(p), (m) => this.config.moduleEnabled(m), (r) => this.auth.hasRole(r)).filter((i) => i.route !== '/dashboard'),
  );
}

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink, TPipe],
  template: `
    <h1>{{ 'error.forbidden.title' | t }}</h1>
    <p>{{ 'error.forbidden.text' | t }}</p>
    <a routerLink="/dashboard">{{ 'common.backHome' | t }}</a>
  `,
})
export class Forbidden {}

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TPipe],
  template: `
    <h1>{{ 'error.notFound.title' | t }}</h1>
    <a routerLink="/dashboard">{{ 'common.backHome' | t }}</a>
  `,
})
export class NotFound {}

/** Stand-in for screens built by later tasks; it keeps the route, the permission guard and the menu entry real. */
@Component({
  selector: 'app-placeholder',
  imports: [TPipe],
  template: `<h1>{{ titleKey | t }}</h1><p>{{ 'common.comingSoon' | t }}</p>`,
})
export class Placeholder {
  protected readonly titleKey = inject(ActivatedRoute).snapshot.data['titleKey'] as string;
}
