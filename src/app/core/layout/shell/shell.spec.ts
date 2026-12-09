import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../auth/auth.service';
import { AppConfigService } from '../../config/app-config.service';
import { I18nService } from '../../i18n/i18n.service';
import { Shell } from './shell';

@Component({ template: '' })
class Page {}

async function open(url: string) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter(['dashboard', 'plans', 'plans/:id', 'doctors', 'check-ins'].map((path) => ({ path, component: Page }))),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api', companyName: 'Co', logoUrl: '', primaryColor: '' }, moduleEnabled: () => true } },
      { provide: I18nService, useValue: { lang: () => 'en', dir: () => 'ltr', canSwitch: () => true, t: (k: string) => k } },
      { provide: AuthService, useValue: { session: () => ({ name: 'Test User' }), hasPermission: () => true, hasRole: () => false } },
    ],
  });
  const router = TestBed.inject(Router);
  const f = TestBed.createComponent(Shell);
  await router.navigateByUrl(url);
  f.detectChanges();
  const el = (id: string): HTMLElement | null => f.nativeElement.querySelector(`[data-testid="${id}"]`);
  const click = async (id: string) => {
    el(id)!.click();
    await f.whenStable();
    f.detectChanges();
  };
  return { router, el, click };
}

describe('Shell breadcrumb', () => {
  it('links the heading to the first screen under it, and marks the current page', async () => {
    const { router, el, click } = await open('/doctors');
    expect(el('crumb-page')?.getAttribute('aria-current')).toBe('page');
    expect(el('crumb-detail')).toBeNull();
    await click('crumb-group');
    expect(router.url).toBe('/check-ins');
  });

  it('shows a third step below a screen, and the screen name leads back', async () => {
    const { router, el, click } = await open('/plans/p1');
    expect(el('crumb-detail')?.textContent).toContain('crumb.detail');
    await click('crumb-page');
    expect(router.url).toBe('/plans');
  });

  it('drops a search from the address when the screen name is clicked', async () => {
    const { router, click } = await open('/doctors?search=abc');
    await click('crumb-page');
    expect(router.url).toBe('/doctors');
  });
});
