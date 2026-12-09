import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../config/app-config.service';
import { I18nService } from '../i18n/i18n.service';
import { PreferencesService } from '../preferences/preferences.service';
import { GlobalSearch } from './global-search/global-search';
import { MENU, MenuItem } from './menu';
import { NotificationBell } from './notification-bell/notification-bell';
import { SettingsPanel } from './settings-panel/settings-panel';

const use = vi.fn().mockResolvedValue(undefined);

function configure() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api', primaryColor: '' } } },
      { provide: I18nService, useValue: { lang: () => 'en', dir: () => 'ltr', canSwitch: () => true, use, t: (k: string) => k } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

const items = (...routes: string[]): MenuItem[] => MENU.filter((m) => !m.role && routes.includes(m.route));

describe('GlobalSearch', () => {
  function setup(menu: MenuItem[]) {
    vi.useFakeTimers();
    const http = configure();
    const f = TestBed.createComponent(GlobalSearch);
    f.componentRef.setInput('menu', menu);
    f.detectChanges();
    const input: HTMLInputElement = f.nativeElement.querySelector('[data-testid="global-search"]');
    const type = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      f.detectChanges();
    };
    const results = (): HTMLButtonElement[] => [...f.nativeElement.querySelectorAll('[data-testid="search-result"]')];
    return { http, f, input, type, results };
  }

  it('finds screens of the menu without asking the server for records the user cannot open', () => {
    const { http, type, results } = setup(items('/dashboard', '/notifications'));
    type('notif');
    expect(results().map((r) => r.textContent?.trim())).toEqual(['menu.notifications']);
    http.verify();
    vi.useRealTimers();
  });

  it('searches doctors, and opens the doctors screen with the chosen name', () => {
    const { http, f, type, results } = setup(items('/doctors'));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    type('sam');
    http.expectOne((r) => r.url === '/api/doctors' && r.params.get('search') === 'sam').flush({ items: [{ id: 'd1', fullName: 'Dr. Sample', code: 'D-1' }], total: 1 });
    f.detectChanges();
    results()[0].click();
    expect(navigate).toHaveBeenCalledWith(['/doctors'], { queryParams: { search: 'Dr. Sample' } });
    vi.useRealTimers();
  });

  it('looks an order number up on the order desk, in any status', () => {
    const { http, type } = setup(items('/desk'));
    type('#1004');
    const request = http.expectOne((r) => r.url.endsWith('/orders') && r.params.get('orderNo') === '1004');
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ items: [], total: 0 });
    vi.useRealTimers();
  });

  it('says so when nothing matches, also when a source fails', () => {
    const { http, f, type } = setup(items('/doctors'));
    type('zzz');
    http.expectOne((r) => r.url === '/api/doctors').flush({}, { status: 500, statusText: 'Server Error' });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="search-empty"]')).not.toBeNull();
    vi.useRealTimers();
  });
});

describe('NotificationBell', () => {
  const note = { id: 'n1', titleEn: 'Order accepted', titleAr: '', bodyEn: 'Body', bodyAr: '', readAt: null, createdAt: '2026-12-07T10:00:00Z' };

  function setup() {
    const http = configure();
    const f = TestBed.createComponent(NotificationBell);
    f.detectChanges();
    const el = (id: string): HTMLElement | null => f.nativeElement.querySelector(`[data-testid="${id}"]`);
    const click = (id: string) => { el(id)!.click(); f.detectChanges(); };
    const open = (list: unknown[]) => {
      click('bell');
      http.expectOne((r) => r.url === '/api/notifications').flush(list);
      f.detectChanges();
    };
    return { http, f, el, click, open };
  }

  it('lists the latest notifications only when opened', () => {
    const { http, el, open } = setup();
    http.expectNone('/api/notifications');
    open([note]);
    expect(el('bell-item')?.textContent).toContain('Order accepted');
  });

  it('marks everything read and drops the dot', () => {
    const { http, f, el, click, open } = setup();
    open([note]);
    TestBed.inject(HttpTestingController);
    f.componentInstance['api'].unread.set(1);
    f.detectChanges();
    expect(el('bell-dot')).not.toBeNull();
    click('bell-read-all');
    http.expectOne('/api/notifications/read-all').flush({ marked: 1 });
    f.detectChanges();
    expect(el('bell-dot')).toBeNull();
    expect(el('bell-item')?.classList.contains('unread')).toBe(false);
  });

  it('shows an empty message and closes on a click elsewhere', () => {
    const { f, el, open } = setup();
    open([]);
    expect(el('bell-empty')).not.toBeNull();
    document.body.click();
    f.detectChanges();
    expect(el('bell-panel')).toBeNull();
  });
});

describe('SettingsPanel', () => {
  beforeEach(() => { localStorage.clear(); use.mockClear(); });

  function setup() {
    configure();
    const f = TestBed.createComponent(SettingsPanel);
    f.componentRef.setInput('open', true);
    f.detectChanges();
    const click = (id: string) => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
      (el.querySelector('button') ?? el).click();
      f.detectChanges();
    };
    return { f, click, prefs: TestBed.inject(PreferencesService) };
  }

  it('changes theme, appearance and animations, and resets them', () => {
    const { click, prefs } = setup();
    click('theme-violet');
    click('mode-dark');
    click('motion');
    expect([prefs.theme(), prefs.mode(), prefs.motion()]).toEqual(['violet', 'dark', false]);
    click('settings-reset');
    expect([prefs.theme(), prefs.mode(), prefs.motion()]).toEqual(['default', 'light', true]);
  });

  it('switches the language', () => {
    const { click } = setup();
    click('lang-ar');
    expect(use).toHaveBeenCalledWith('ar');
  });
});
