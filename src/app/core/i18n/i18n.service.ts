import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService, Lang } from '../config/app-config.service';

export type { Lang };
const STORAGE_KEY = 'axil.lang';

/** English and Arabic at run time. Arabic switches the whole document to right-to-left. */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly dictionary = signal<Record<string, string>>({});

  readonly lang = signal<Lang>('en');
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));

  /** The language switch is offered only when the company supports more than one language. */
  readonly canSwitch = computed(() => this.config.value.supportedLocales.length > 1);

  async init(): Promise<void> {
    const supported = this.config.value.supportedLocales;
    const saved = this.stored();
    await this.use(saved && supported.includes(saved) ? saved : this.config.value.defaultLocale);
  }

  async use(lang: Lang): Promise<void> {
    if (!this.config.value.supportedLocales.includes(lang)) return;
    const dict = await firstValueFrom(this.http.get<Record<string, string>>(`i18n/${lang}.json`));
    this.dictionary.set(dict);
    this.lang.set(lang);
    this.apply(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // not persisted
    }
  }

  toggle(): Promise<void> {
    const next = this.lang() === 'en' ? 'ar' : 'en';
    return this.use(next);
  }

  /** Returns the key itself when a translation is missing, so gaps are visible. */
  t(key: string): string {
    return this.dictionary()[key] ?? key;
  }

  private apply(lang: Lang): void {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }

  private stored(): Lang | null {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v === 'en' || v === 'ar' ? v : null;
    } catch {
      return null;
    }
  }
}
