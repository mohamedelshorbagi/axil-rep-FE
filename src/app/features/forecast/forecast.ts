import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/auth/auth.service';
import { ForecastApi, ForecastRow, firstOfMonth, parseForecastLines } from '../../core/forecast/forecast.api';

/** Monthly sales forecast per product. Managers (forecast.manage) set a month from lines of "product code, quantity"; others with forecast.view read it. */
@Component({
  selector: 'app-forecast',
  imports: [FormsModule, Button, Message, Textarea, TPipe],
  templateUrl: './forecast.html',
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin-bottom: 0.75rem; }
    .month { margin-bottom: 1rem; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.4rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .set { display: grid; gap: 0.5rem; max-width: 32rem; margin-top: 1.5rem; }
    textarea { width: 100%; }
  `,
})
export class Forecast implements OnInit {
  private readonly api = inject(ForecastApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  protected readonly lang = this.i18n.lang;
  protected readonly canManage = computed(() => this.auth.hasPermission('forecast.manage'));
  protected readonly rows = signal<ForecastRow[]>([]);
  protected readonly grouped = computed(() => {
    const m = new Map<string, ForecastRow[]>();
    for (const r of this.rows()) m.set(r.period, [...(m.get(r.period) ?? []), r]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([period, rows]) => ({ period, rows, total: rows.reduce((s, r) => s + r.quantity, 0) }));
  });
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected from = '';
  protected to = '';
  protected month = '';
  protected text = '';

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.list(firstOfMonth(this.from), firstOfMonth(this.to)).subscribe({
      next: (r) => { this.rows.set(r); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  save(): void {
    this.notice.set(null);
    const period = firstOfMonth(this.month);
    if (!period) return this.formError.set(this.i18n.t('forecast.err.month'));
    const p = parseForecastLines(this.text);
    if (p.error) return this.formError.set(`${this.i18n.t(p.error)}${p.line ? ` (${p.line})` : ''}`);
    this.formError.set(null);
    this.busy.set(true);
    this.api.set(period, p.items).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t('forecast.saved').replace('{c}', String(r.created)).replace('{u}', String(r.updated)) });
        this.text = '';
        this.load();
      },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') }); },
    });
  }
}
