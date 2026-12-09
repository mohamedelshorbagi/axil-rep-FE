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
  templateUrl: './dashboard.html',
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
  templateUrl: './forbidden.html',
})
export class Forbidden {}

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TPipe],
  templateUrl: './not-found.html',
})
export class NotFound {}

/** Stand-in for screens built by later tasks; it keeps the route, the permission guard and the menu entry real. */
@Component({
  selector: 'app-placeholder',
  imports: [TPipe],
  templateUrl: './placeholder.html',
})
export class Placeholder {
  protected readonly titleKey = inject(ActivatedRoute).snapshot.data['titleKey'] as string;
}
