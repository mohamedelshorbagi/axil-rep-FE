import { Injectable } from '@angular/core';

/** Per-company runtime settings read from /config.json at start-up. Nothing company-specific lives in the source. */
export interface AppConfig {
  apiBaseUrl: string;
  companyName: string;
  logoUrl: string;
  mapsApiKey: string;
}

const DEFAULTS: AppConfig = { apiBaseUrl: '/api', companyName: 'AXIL-REP', logoUrl: '', mapsApiKey: '' };

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private current: AppConfig = DEFAULTS;

  get value(): AppConfig {
    return this.current;
  }

  async load(): Promise<void> {
    try {
      const response = await fetch('config.json', { cache: 'no-store' });
      if (response.ok) {
        this.current = { ...DEFAULTS, ...(await response.json()) };
      }
    } catch {
      // keep defaults: the API base URL falls back to /api
    }
  }
}
