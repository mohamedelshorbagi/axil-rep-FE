import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  let i18n: I18nService;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    i18n = TestBed.inject(I18nService);
    ctrl = TestBed.inject(HttpTestingController);
  });

  it('starts in English, left-to-right', async () => {
    const done = i18n.init();
    ctrl.expectOne('i18n/en.json').flush({ 'menu.dashboard': 'Dashboard' });
    await done;
    expect(i18n.t('menu.dashboard')).toBe('Dashboard');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
  });

  it('switching to Arabic flips the whole document to right-to-left and remembers the choice', async () => {
    const done = i18n.use('ar');
    ctrl.expectOne('i18n/ar.json').flush({ 'menu.dashboard': 'لوحة التحكم' });
    await done;
    expect(i18n.t('menu.dashboard')).toBe('لوحة التحكم');
    expect(document.documentElement.dir).toBe('rtl');
    expect(i18n.dir()).toBe('rtl');
    expect(localStorage.getItem('axil.lang')).toBe('ar');
  });

  it('shows the key when a translation is missing', () => {
    expect(i18n.t('no.such.key')).toBe('no.such.key');
  });
});

describe('translation files', () => {
  it('English and Arabic have exactly the same keys', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it('no translation is empty', () => {
    for (const dict of [en, ar]) for (const v of Object.values(dict)) expect(v.trim()).not.toBe('');
  });
});
