import { Injectable, computed, inject, signal } from '@angular/core';
import { updatePrimaryPalette } from '@primeuix/themes';
import { AppConfigService } from '../config/app-config.service';
import { paletteFrom } from '../config/branding';
import { DEFAULT_PRIMARY } from '../config/theme';

export type ThemeCode = 'default' | 'violet' | 'coral' | 'ocean';
export type Appearance = 'light' | 'dark' | 'device';
export type Density = 'comfortable' | 'compact';

export interface Preferences {
  theme: ThemeCode;
  mode: Appearance;
  motion: boolean;
  density: Density;
}

/** Product themes of the V1 prototype. `default` has no colours here: it is whatever the company configured. */
export const THEMES: Record<Exclude<ThemeCode, 'default'>, { primary: string; side: string }> = {
  violet: { primary: '#5b3df5', side: '#170f3d' },
  coral: { primary: '#d83a2b', side: '#2c1033' },
  ocean: { primary: '#2563eb', side: '#0b1f3a' },
};

export const DEFAULT_PREFERENCES: Preferences = { theme: 'default', mode: 'light', motion: true, density: 'comfortable' };

const STORAGE_KEY = 'axil.preferences';
const CODES: readonly string[] = ['default', ...Object.keys(THEMES)];
const MODES: readonly string[] = ['light', 'dark', 'device'];
const DENSITIES: readonly string[] = ['comfortable', 'compact'];

/** Theme colour, light or dark, density and animations. Kept in this browser only; the language has its own service. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly config = inject(AppConfigService);
  private readonly current = signal<Preferences>(DEFAULT_PREFERENCES);
  private readonly deviceDark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  private paletteChanged = false;

  readonly theme = computed(() => this.current().theme);
  readonly mode = computed(() => this.current().mode);
  readonly motion = computed(() => this.current().motion);
  readonly density = computed(() => this.current().density);

  /** The company's colour, or the product default when none is configured. */
  get defaultPrimary(): string {
    return this.config.value.primaryColor || DEFAULT_PRIMARY;
  }

  init(): void {
    this.current.set(this.stored());
    this.deviceDark?.addEventListener?.('change', () => this.apply());
    this.apply();
  }

  set(change: Partial<Preferences>): void {
    this.current.update((p) => ({ ...p, ...change }));
    this.save();
    this.apply();
  }

  reset(): void {
    this.set(DEFAULT_PREFERENCES);
  }

  private apply(): void {
    const { theme, mode, motion, density } = this.current();
    const root = document.documentElement;
    const dark = mode === 'dark' || (mode === 'device' && !!this.deviceDark?.matches);
    root.classList.toggle('app-dark', dark);
    root.dataset['motion'] = motion ? 'on' : 'off';
    root.dataset['density'] = density;

    if (theme === 'default') {
      root.style.removeProperty('--side');
      // The start-up theme already is the default; repaint only after another one was shown.
      if (this.paletteChanged) updatePrimaryPalette(paletteFrom(this.defaultPrimary));
    } else {
      root.style.setProperty('--side', THEMES[theme].side);
      updatePrimaryPalette(paletteFrom(THEMES[theme].primary));
      this.paletteChanged = true;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current()));
    } catch {
      // not persisted
    }
  }

  /** Anything unreadable or unknown falls back to the default, field by field. */
  private stored(): Preferences {
    try {
      const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Preferences> | null;
      return {
        theme: v && CODES.includes(v.theme as string) ? (v.theme as ThemeCode) : DEFAULT_PREFERENCES.theme,
        mode: v && MODES.includes(v.mode as string) ? (v.mode as Appearance) : DEFAULT_PREFERENCES.mode,
        motion: typeof v?.motion === 'boolean' ? v.motion : DEFAULT_PREFERENCES.motion,
        density: v && DENSITIES.includes(v.density as string) ? (v.density as Density) : DEFAULT_PREFERENCES.density,
      };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  }
}
