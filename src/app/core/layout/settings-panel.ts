import { Component, inject, model } from '@angular/core';
import { Button } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { Icon } from '../../shared/icon';
import { I18nService, Lang } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { AppConfigService } from '../config/app-config.service';
import { Appearance, PreferencesService, THEMES, ThemeCode } from '../preferences/preferences.service';

/** The prototype's settings drawer: theme colour, appearance, language, animations, reset. Changes apply at once. */
@Component({
  selector: 'app-settings-panel',
  imports: [Drawer, Button, Icon, TPipe],
  templateUrl: './settings-panel.html',
  styles: `
    .set { display: flex; flex-direction: column; gap: 1.4rem; }
    section { display: flex; flex-direction: column; gap: 0.6rem; }
    section.line { flex-direction: row; align-items: center; justify-content: space-between; gap: 1rem; }
    .tiny { margin: 0; font-size: 0.8rem; color: var(--ink6); }
    .themes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
    .theme { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; padding: 0.6rem; text-align: start; border: 1.5px solid var(--line); border-radius: 14px; background: var(--surf); color: var(--ink); cursor: pointer; }
    .theme[aria-pressed='true'] { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
    .name { font-size: 0.85rem; font-weight: 500; }
    .tick { position: absolute; inset-block-start: 0.5rem; inset-inline-end: 0.5rem; display: grid; place-items: center; inline-size: 1.35rem; block-size: 1.35rem; border-radius: 50%; background: var(--ink); color: var(--surf); }
    .tick app-icon { inline-size: 0.8rem; block-size: 0.8rem; }
    .prev { display: flex; inline-size: 100%; block-size: 58px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--canvas); }
    .prev > i { inline-size: 26%; }
    .prev > span { flex: 1; display: flex; flex-direction: column; gap: 6px; padding: 10px; }
    .prev > span i { display: block; block-size: 7px; border-radius: 4px; background: var(--line); }
    .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3px; padding: 3px; border-radius: 12px; background: var(--line2); }
    .seg button { min-block-size: 2.6rem; border: 0; border-radius: 9px; background: none; color: var(--ink6); font-size: 0.87rem; font-weight: 500; cursor: pointer; }
    .seg button[aria-pressed='true'] { background: var(--surf); color: var(--p8); box-shadow: 0 1px 3px rgb(15 23 42 / 0.12); }
    .switch { position: relative; flex: none; inline-size: 46px; block-size: 28px; border: 0; border-radius: 999px; background: var(--line3); cursor: pointer; }
    .switch::after { content: ''; position: absolute; inset-block-start: 3px; inset-inline-start: 3px; inline-size: 22px; block-size: 22px; border-radius: 50%; background: #fff; transition: inset-inline-start 0.15s; }
    .switch[aria-checked='true'] { background: var(--p6); }
    .switch[aria-checked='true']::after { inset-inline-start: 21px; }
    .actions { display: flex; justify-content: space-between; gap: 0.75rem; }
  `,
})
export class SettingsPanel {
  readonly open = model(false);
  protected readonly prefs = inject(PreferencesService);
  protected readonly i18n = inject(I18nService);
  private readonly branded = !!inject(AppConfigService).value.primaryColor;

  protected readonly defaultName = this.branded ? 'settings.theme.company' : 'settings.theme.teal';
  protected readonly themes: { code: ThemeCode; primary: string; side: string }[] = [
    { code: 'default', primary: this.prefs.defaultPrimary, side: `color-mix(in srgb, ${this.prefs.defaultPrimary} 45%, #000)` },
    ...(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((code) => ({ code, ...THEMES[code] })),
  ];
  protected readonly modes: Appearance[] = ['light', 'dark', 'device'];
  /** Language names are written in their own language, so they are not translated. */
  protected readonly languages: { code: Lang; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'ar', name: 'العربية' },
  ];

  protected useLanguage(lang: Lang): void {
    if (lang !== this.i18n.lang()) void this.i18n.use(lang);
  }
}
