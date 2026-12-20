import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { MENU, menuModules, visibleMenu } from '../../core/layout/menu';
import { Icon } from '../../shared/icon/icon';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Icon, TPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly auth = inject(AuthService);
  private readonly config = inject(AppConfigService);

  /** The user's modules; a tile opens the first screen of its module. */
  protected readonly modules = computed(() =>
    menuModules(visibleMenu(MENU, (p) => this.auth.hasPermission(p), (m) => this.config.moduleEnabled(m), (r) => this.auth.hasRole(r))),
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
