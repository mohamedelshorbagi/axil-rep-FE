import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TPipe } from '../../core/i18n/t.pipe';

@Component({
  selector: 'app-dashboard',
  imports: [TPipe],
  template: `<h1>{{ 'menu.dashboard' | t }}</h1><p>{{ auth.session()?.name }}</p>`,
})
export class Dashboard {
  protected readonly auth = inject(AuthService);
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
