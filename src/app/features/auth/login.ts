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

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, Button, InputText, Message, Password, TPipe],
  template: `
    <main class="login">
      <form class="card" (ngSubmit)="submit()" #form="ngForm">
        @if (logoUrl) {
          <img [src]="logoUrl" [alt]="company" class="logo" />
        }
        <h1>{{ company }}</h1>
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
    .login { display: grid; place-items: center; min-block-size: 100vh; padding: 1rem; }
    .card { background: var(--p-content-background, #fff); padding: 1.5rem; border-radius: 0.75rem; box-shadow: 0 1px 4px rgb(0 0 0 / 0.1); display: flex; flex-direction: column; gap: 0.75rem; inline-size: min(24rem, 100%); }
    h1 { margin: 0 0 0.5rem; text-align: center; }
    .register { text-align: center; }
    .logo { max-block-size: 4rem; max-inline-size: 100%; align-self: center; object-fit: contain; }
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
