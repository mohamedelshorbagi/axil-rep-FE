import { Injectable } from '@angular/core';

export type Lang = 'en' | 'ar';

export interface ModuleInfo {
  code: string;
  nameEn: string;
  nameAr: string;
  enabled: boolean;
  sortOrder: number;
}

/**
 * Per-company settings. `config.json` (deployment file) supplies the API address and the Maps key;
 * everything else is read from the backend's public `/config` endpoint at start-up. Nothing company-specific
 * lives in the source.
 */
export interface AppConfig {
  apiBaseUrl: string;
  companyName: string;
  logoUrl: string;
  mapsApiKey: string;
  primaryColor: string;
  defaultLocale: Lang;
  supportedLocales: Lang[];
  modules: ModuleInfo[];
}

export const DEFAULT_CONFIG: AppConfig = {
  apiBaseUrl: '/api',
  companyName: 'AXIL-REP',
  logoUrl: '',
  mapsApiKey: '',
  primaryColor: '',
  defaultLocale: 'en',
  supportedLocales: ['en', 'ar'],
  modules: [],
};

/** Turns the backend answer into safe values; anything unexpected falls back to the defaults already in `base`. */
export function mergeRemote(base: AppConfig, remote: unknown): AppConfig {
  if (typeof remote !== 'object' || remote === null) return base;
  const r = remote as Record<string, unknown>;
  const str = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v : fallback);
  const supported = (Array.isArray(r['supportedLocales']) ? r['supportedLocales'] : []).filter(
    (l): l is Lang => l === 'en' || l === 'ar',
  );
  const supportedLocales = supported.length ? supported : base.supportedLocales;
  const wanted = r['defaultLocale'];
  const defaultLocale = (wanted === 'en' || wanted === 'ar') && supportedLocales.includes(wanted) ? wanted : supportedLocales[0];
  const modules = (Array.isArray(r['modules']) ? r['modules'] : [])
    .filter((m): m is Record<string, unknown> => typeof m === 'object' && m !== null && typeof (m as Record<string, unknown>)['code'] === 'string')
    .map((m) => ({
      code: m['code'] as string,
      nameEn: str(m['nameEn'], m['code'] as string),
      nameAr: str(m['nameAr'], m['code'] as string),
      enabled: m['enabled'] !== false,
      sortOrder: typeof m['sortOrder'] === 'number' ? m['sortOrder'] : 0,
    }));
  const color = str(r['primaryColor'], base.primaryColor);
  return {
    ...base,
    companyName: str(r['companyName'], base.companyName),
    // an empty logo from the backend keeps the one the deployment's config.json names
    logoUrl: str(r['logoUrl'], base.logoUrl),
    primaryColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : base.primaryColor,
    defaultLocale,
    supportedLocales,
    modules,
  };
}

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private current: AppConfig = DEFAULT_CONFIG;

  get value(): AppConfig {
    return this.current;
  }

  /** A module is available unless the backend lists it as disabled. Unknown modules count as available. */
  moduleEnabled(code: string | undefined): boolean {
    if (!code) return true;
    return this.current.modules.find((m) => m.code === code)?.enabled ?? true;
  }

  async load(): Promise<void> {
    try {
      const response = await fetch('config.json', { cache: 'no-store' });
      if (response.ok) {
        this.current = { ...DEFAULT_CONFIG, ...(await response.json()) };
      }
    } catch {
      // keep defaults: the API base URL falls back to /api
    }
    try {
      const response = await fetch(`${this.current.apiBaseUrl}/config`, { cache: 'no-store' });
      if (response.ok) {
        this.current = mergeRemote(this.current, await response.json());
      }
    } catch {
      // backend not reachable at start-up: the file values and defaults stay in use
    }
  }
}
