import { EmptyState } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { MarketingApi, RoiLine, RoiReport, SALES_HEADER, SalesPreview, SalesRow, parseSalesCsv, roiText, validateRange } from '../../../core/marketing/marketing.api';

/** Marketing return on investment per doctor and per rep (increase in pharmacy sales against the period before, minus cost, over cost), and the monthly pharmacy sales upload that feeds it. */
@Component({
  selector: 'app-roi',
  imports: [FormsModule, NgTemplateOutlet, Button, Message, Textarea, TPipe, EmptyState],
  templateUrl: './roi.html',
  styleUrl: './roi.scss',
})
export class Roi {
  private readonly api = inject(MarketingApi);
  private readonly i18n = inject(I18nService);
  protected readonly header = SALES_HEADER;
  protected readonly report = signal<RoiReport | null>(null);
  protected readonly preview = signal<SalesPreview | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected from = `${new Date().getUTCFullYear()}-01`;
  protected to = new Date().toISOString().slice(0, 7);
  protected csv = '';
  private rows: SalesRow[] = [];

  protected pct(r: number | null): string { return roiText(r); }
  protected canUpload(): boolean { const p = this.preview(); return !!p && p.invalid === 0 && p.valid > 0; }

  load(): void {
    const err = validateRange(this.from, this.to);
    if (err) return this.error.set(this.i18n.t(err));
    this.error.set(null); this.busy.set(true);
    this.api.roi(this.from, this.to).subscribe({
      next: (r) => { this.busy.set(false); this.report.set(r); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.error.set(this.msg(e)); },
    });
  }

  pick(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => { this.csv = String(rd.result ?? ''); this.preview.set(null); };
    rd.readAsText(file);
  }

  check(): void {
    this.notice.set(null);
    const p = parseSalesCsv(this.csv);
    if (p.error) { this.preview.set(null); return this.formError.set(`${this.i18n.t(p.error)}${p.line ? ` (${p.line})` : ''}`); }
    this.formError.set(null); this.rows = p.rows; this.busy.set(true);
    this.api.previewSales(p.rows).subscribe({
      next: (x) => { this.preview.set(x); this.busy.set(false); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(this.msg(e)); },
    });
  }

  upload(): void {
    if (!this.canUpload()) return;
    this.busy.set(true);
    this.api.uploadSales(this.rows).subscribe({
      next: (n) => { this.busy.set(false); this.preview.set(null); this.csv = ''; this.notice.set(this.i18n.t('roi.uploaded').replace('{n}', String(n))); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(this.msg(e)); },
    });
  }

  private msg(e: HttpErrorResponse): string { return (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed'); }
}
