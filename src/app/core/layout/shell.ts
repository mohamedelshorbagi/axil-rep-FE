import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Button } from 'primeng/button';
import { AuthService } from '../auth/auth.service';
import { AppConfigService } from '../config/app-config.service';
import { I18nService } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { MENU, visibleMenu } from './menu';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button, TPipe],
  template: `
    <header class="topbar">
      <div class="brand">
        @if (config.logoUrl) {
          <img [src]="config.logoUrl" [alt]="config.companyName" class="logo" />
        }
        <span class="company">{{ config.companyName }}</span>
      </div>
      <div class="actions">
        <span class="user">{{ auth.session()?.name }}</span>
        @if (i18n.canSwitch()) {
        <p-button
          [label]="i18n.lang() === 'en' ? 'العربية' : 'English'"
          severity="secondary"
          size="small"
          (onClick)="i18n.toggle()"
          data-testid="lang-toggle"
        />
        }
        <p-button
          [label]="'common.logout' | t"
          severity="secondary"
          size="small"
          (onClick)="logout()"
          data-testid="logout"
        />
      </div>
    </header>
    <div class="body">
      <nav class="nav" aria-label="Main">
        @for (item of menu(); track item.route) {
          <a class="nav-item" [routerLink]="item.route" routerLinkActive="active">
            <span>{{ item.labelKey | t }}</span>
          </a>
        }
      </nav>
      <main class="content"><router-outlet /></main>
    </div>
  `,
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  private readonly appConfig = inject(AppConfigService);
  protected readonly config = this.appConfig.value;
  private readonly router = inject(Router);

  protected readonly menu = computed(() => visibleMenu(MENU, (p) => this.auth.hasPermission(p), (m) => this.appConfig.moduleEnabled(m), (r) => this.auth.hasRole(r)));

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
  }
}
