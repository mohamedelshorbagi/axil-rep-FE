import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type Lang = 'en' | 'ar';
const STORAGE_KEY = 'axil.lang';

/** English and Arabic at run time. Arabic switches the whole document to right-to-left. */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly http = inject(HttpClient);
  private readonly dictionary = signal<Record<string, string>>({});

  readonly lang = signal<Lang>('en');
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));

  async init(): Promise<void> {
    await this.use(this.stored() ?? 'en');
  }

  async use(lang: Lang): Promise<void> {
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
    return this.use(this.lang() === 'en' ? 'ar' : 'en');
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
