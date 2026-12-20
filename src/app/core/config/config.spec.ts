import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, mergeRemote } from './app-config.service';
import { paletteFrom } from './branding';
import { MENU, visibleMenu } from '../layout/menu';

describe('mergeRemote', () => {
  it('takes company values from the backend answer', () => {
    const c = mergeRemote(DEFAULT_CONFIG, {
      companyName: 'Acme Pharma',
      logoUrl: 'https://cdn.example/logo.png',
      primaryColor: '#112233',
      defaultLocale: 'ar',
      supportedLocales: ['ar', 'en'],
      modules: [{ code: 'orders', nameEn: 'Orders', nameAr: 'الطلبات', enabled: false, sortOrder: 2 }],
    });
    expect(c.companyName).toBe('Acme Pharma');
    expect(c.primaryColor).toBe('#112233');
    expect(c.defaultLocale).toBe('ar');
    expect(c.modules[0].enabled).toBe(false);
    expect(c.apiBaseUrl).toBe('/api'); // deployment values are kept
  });

  it('ignores garbage and keeps the defaults', () => {
    expect(mergeRemote(DEFAULT_CONFIG, null)).toBe(DEFAULT_CONFIG);
    expect(mergeRemote(DEFAULT_CONFIG, 'x')).toBe(DEFAULT_CONFIG);
    const c = mergeRemote(DEFAULT_CONFIG, {
      companyName: '  ',
      primaryColor: 'red',
      supportedLocales: ['fr'],
      defaultLocale: 'fr',
      modules: [{ nope: 1 }, 5, null],
    });
    expect(c.companyName).toBe('AXIL-REP');
    expect(c.primaryColor).toBe('');
    expect(c.supportedLocales).toEqual(['en', 'ar']);
    expect(c.defaultLocale).toBe('en');
    expect(c.modules).toEqual([]);
  });

  it('takes the logo from the backend, but an empty one keeps the deployment file logo', () => {
    const file = { ...DEFAULT_CONFIG, logoUrl: 'branding/logo.png' };
    expect(mergeRemote(file, { logoUrl: '' }).logoUrl).toBe('branding/logo.png');
    expect(mergeRemote(file, {}).logoUrl).toBe('branding/logo.png');
    expect(mergeRemote(file, { logoUrl: 'https://cdn.example/logo.png' }).logoUrl).toBe('https://cdn.example/logo.png');
  });

  it('keeps the default language inside the supported ones', () => {
    const c = mergeRemote(DEFAULT_CONFIG, { supportedLocales: ['ar'], defaultLocale: 'en' });
    expect(c.defaultLocale).toBe('ar');
  });
});

describe('paletteFrom', () => {
  it('builds the 11 shades with the brand colour at 500, lighter below and darker above', () => {
    const p = paletteFrom('#336699');
    expect(Object.keys(p)).toHaveLength(11);
    expect(p['500']).toBe('#336699');
    expect(p['50'] > p['500']).toBe(true);
    expect(p['950'] < p['500']).toBe(true);
    expect(Object.values(p).every((v) => /^#[0-9a-f]{6}$/.test(v))).toBe(true);
  });
});

describe('menu and modules', () => {
  const all = () => true;
  it('hides items of a module the company switched off', () => {
    const items = [
      { labelKey: 'a', route: '/a', module: 'orders' },
      { labelKey: 'b', route: '/b' },
    ];
    expect(visibleMenu(items, all, (m) => m !== 'orders').map((i) => i.route)).toEqual(['/b']);
    expect(visibleMenu(items, all).map((i) => i.route)).toEqual(['/a', '/b']);
  });

  it('still applies permissions on top of modules', () => {
    const items = [{ labelKey: 'a', route: '/a', module: 'orders', permission: 'orders.view' }];
    expect(visibleMenu(items, () => false, () => true)).toEqual([]);
  });

  it('keeps the admin menu intact', () => {
    // with every role at once, only the items a role replaces with its own screen are left out
    expect(visibleMenu(MENU, all, () => true, () => true).length).toBe(MENU.filter((m) => !m.notRole).length);
  });
});
