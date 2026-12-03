import { Injectable } from '@angular/core';

export interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

const KEY = 'axil.session';

@Injectable({ providedIn: 'root' })
export class TokenStorage {
  read(): TokenPair | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as TokenPair) : null;
    } catch {
      return null;
    }
  }

  write(tokens: TokenPair): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(tokens));
    } catch {
      // storage unavailable: the session lasts until the page is closed
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // nothing to clear
    }
  }
}
