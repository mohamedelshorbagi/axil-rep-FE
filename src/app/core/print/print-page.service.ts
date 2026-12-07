import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { I18nService } from '../i18n/i18n.service';

/**
 * Opens the server's printable page (A4, Arabic or English) for an order, a picking slip or a report. The request carries the
 * sign-in token, so the page is fetched here and shown from a temporary address; the browser's print dialog does the rest.
 */
@Injectable({ providedIn: 'root' })
export class PrintPageService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;
  private readonly i18n = inject(I18nService);

  /** The path the server serves for each page; the language is the one the user sees. */
  readonly paths = {
    order: (id: string) => `/orders/${id}/print`,
    deskOrder: (id: string) => `/desk/orders/${id}/print`,
    pickingSlip: (id: string) => `/fulfilment/orders/${id}/print`,
  };

  fetch(path: string): Observable<Blob> {
    const url = `${this.base}${path}${path.includes('?') ? '&' : '?'}lang=${this.i18n.lang()}`;
    return this.http.get(url, { responseType: 'text' }).pipe(map((html) => new Blob([html], { type: 'text/html;charset=utf-8' })));
  }

  /** Fetches the page and opens it in a new tab. The tab is opened first so a pop-up blocker allows it. */
  open(path: string): Observable<Blob> {
    const tab = window.open('', '_blank');
    return this.fetch(path).pipe(
      tap({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          if (tab) tab.location.href = url;
          else window.open(url, '_blank');
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: () => tab?.close(),
      }),
    );
  }
}
