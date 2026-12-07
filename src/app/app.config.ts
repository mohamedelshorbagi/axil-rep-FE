import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AppTheme } from './core/config/theme';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AppConfigService } from './core/config/app-config.service';
import { applyBranding } from './core/config/branding';
import { I18nService } from './core/i18n/i18n.service';
import { PreferencesService } from './core/preferences/preferences.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    providePrimeNG({ theme: { preset: AppTheme, options: { darkModeSelector: '.app-dark' } } }),
    // Company settings first, then the language (the dictionary is fetched over HTTP).
    provideAppInitializer(async () => {
      // inject() only works before the first await, so both services are taken up front.
      const config = inject(AppConfigService);
      const i18n = inject(I18nService);
      const preferences = inject(PreferencesService);
      await config.load();
      applyBranding(config.value.primaryColor, config.value.companyName);
      preferences.init();
      await i18n.init();
    }),
  ],
};
