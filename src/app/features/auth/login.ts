import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Icon } from '../../shared/icon';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, Button, Icon, InputText, Message, Password, TPipe],
  template: `
    <main class="login">
      <section class="art">
        <div class="brand">
          @if (logoUrl) {
            <img [src]="logoUrl" [alt]="company" class="logo" />
          } @else {
            <span class="mark" aria-hidden="true"><app-icon name="plus" /></span>
          }
          <h1>{{ company }}</h1>
        </div>
        <p class="headline">{{ 'login.headline' | t }}</p>
        <p class="tagline">{{ 'login.tagline' | t }}</p>
        <div class="tiles" aria-hidden="true">
          <span><app-icon name="pill" /></span><span><app-icon name="clipboard" /></span>
          <span><app-icon name="box" /></span><span><app-icon name="store" /></span>
        </div>
      </section>
      <form class="card" (ngSubmit)="submit()" #form="ngForm">
        <h2>{{ 'login.submit' | t }}</h2>
        <label for="identifier">{{ 'login.identifier' | t }}</label>
        <input
          pInputText
          [fluid]="true"
          id="identifier"
          name="identifier"
          [(ngModel)]="identifier"
          autocomplete="username"
          required
        />
        <label for="password">{{ 'login.password' | t }}</label>
        <p-password
          inputId="password"
          name="password"
          [(ngModel)]="password"
          [feedback]="false"
          [toggleMask]="true"
          [fluid]="true"
          autocomplete="current-password"
          required
        />
        @if (error()) {
          <p-message severity="error" data-testid="login-error">{{ error()! | t }}</p-message>
        }
        <p-button
          type="submit"
          [fluid]="true"
          [label]="'login.submit' | t"
          [loading]="busy()"
          [disabled]="form.invalid || busy()"
        />
        @if (i18n.canSwitch()) {
          <p-button
            type="button"
            severity="secondary"
            variant="text"
            [label]="i18n.lang() === 'en' ? 'العربية' : 'English'"
            (onClick)="i18n.toggle()"
          />
        }
        <a routerLink="/register" class="register" data-testid="register-link">{{ 'login.register' | t }}</a>
      </form>
    </main>
  `,
  styles: `
    .login { display: grid; grid-template-columns: 1.1fr 1fr; min-block-size: 100vh; }
    .art { display: flex; flex-direction: column; gap: 1.25rem; padding: 2.5rem; background: var(--side); color: #fff; }
    .brand { display: flex; align-items: center; gap: 0.65rem; }
    .brand h1 { margin: 0; font-size: 1.15rem; font-weight: 600; }
    .mark { display: grid; place-items: center; inline-size: 30px; block-size: 30px; border-radius: 9px; background: var(--p6); }
    .logo { max-block-size: 3rem; max-inline-size: 10rem; object-fit: contain; }
    .headline { margin: 1.5rem 0 0; font-size: 2.5rem; font-weight: 600; line-height: 1.15; letter-spacing: -0.03em; max-inline-size: 14ch; }
    .tagline { margin: 0; color: rgb(255 255 255 / 0.75); max-inline-size: 40ch; }
    .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9rem; margin-block-start: auto; }
    .tiles span { display: grid; place-items: center; aspect-ratio: 16 / 9; border-radius: 18px; background: rgb(255 255 255 / 0.07); }
    .tiles app-icon { inline-size: 3rem; block-size: 3rem; color: var(--p5); }
    .card { align-self: center; justify-self: center; inline-size: min(26rem, 90%); display: flex; flex-direction: column; gap: 0.75rem; background: var(--surf); border: 1px solid var(--line); border-radius: 22px; padding: 2rem; }
    .card h2 { margin: 0 0 0.25rem; font-size: 1.5rem; font-weight: 600; }
    label { font-size: 0.87rem; font-weight: 500; color: var(--ink7); }
    .register { text-align: center; color: var(--p6); }
    @media (max-width: 52rem) {
      .login { grid-template-columns: minmax(0, 1fr); align-content: start; }
      .art { padding: 1.25rem; gap: 0.5rem; }
      .headline { font-size: 1.5rem; margin: 0; }
      .tiles, .tagline { display: none; }
      .card { margin-block: 1.5rem; }
    }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly i18n = inject(I18nService);
  private readonly config = inject(AppConfigService).value;
  protected readonly company = this.config.companyName;
  protected readonly logoUrl = this.config.logoUrl;

  protected identifier = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.identifier.trim(), this.password).subscribe({
      next: () => {
        this.busy.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(returnUrl && returnUrl.startsWith('/') ? returnUrl : '/dashboard');
      },
      error: (e: unknown) => {
        this.busy.set(false);
        const status = e instanceof HttpErrorResponse ? e.status : 0;
        this.error.set(
          status === 401 ? 'login.invalid' : status === 429 ? 'login.tooMany' : 'login.failed',
        );
      },
    });
  }
}
