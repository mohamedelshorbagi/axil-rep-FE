import { Component, inject, model } from '@angular/core';
import { Button } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { Icon } from '../../../shared/icon/icon';
import { I18nService, Lang } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';
import { AppConfigService } from '../../config/app-config.service';
import { Appearance, Density, PreferencesService, THEMES, ThemeCode } from '../../preferences/preferences.service';

/** The prototype's settings drawer: theme colour, appearance, language, animations, reset. Changes apply at once. */
@Component({
  selector: 'app-settings-panel',
  imports: [Drawer, Button, Icon, TPipe],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.scss',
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
  protected readonly densities: Density[] = ['comfortable', 'compact'];
  /** Language names are written in their own language, so they are not translated. */
  protected readonly languages: { code: Lang; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'ar', name: 'العربية' },
  ];

  protected useLanguage(lang: Lang): void {
    if (lang !== this.i18n.lang()) void this.i18n.use(lang);
  }
}
