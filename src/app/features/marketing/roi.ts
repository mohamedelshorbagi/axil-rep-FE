import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { MarketingApi, RoiLine, RoiReport, SALES_HEADER, SalesPreview, SalesRow, parseSalesCsv, roiText, validateRange } from '../../core/marketing/marketing.api';

/** Marketing return on investment per doctor and per rep (increase in pharmacy sales against the period before, minus cost, over cost), and the monthly pharmacy sales upload that feeds it. */
@Component({
  selector: 'app-roi',
  imports: [FormsModule, NgTemplateOutlet, Button, Message, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'roi.title' | t }}</h1><p class="muted">{{ 'roi.subtitle' | t }}</p></div></header>
    <div class="bar">
      <label>{{ 'roi.from' | t }} <input type="month" [(ngModel)]="from" class="ltr" data-testid="from" /></label>
      <label>{{ 'roi.to' | t }} <input type="month" [(ngModel)]="to" class="ltr" data-testid="to" /></label>
      <p-button size="small" [label]="'forecast.show' | t" [disabled]="busy()" (onClick)="load()" data-testid="show" />
    </div>
    @if (error(); as e) { <p-message severity="error" data-testid="error">{{ e }}</p-message> }
    @if (report(); as r) {
      <p class="muted small" data-testid="periods">{{ r.from }} – {{ r.to }} · {{ 'roi.against' | t }} {{ r.previousFrom }} – {{ r.previousTo }}</p>
      <p data-testid="total"><strong>{{ 'roi.total' | t }}:</strong> {{ 'roi.cost' | t }} <span class="ltr">{{ r.total.cost.toFixed(2) }}</span> · {{ 'roi.increase' | t }} <span class="ltr">{{ r.total.increase.toFixed(2) }}</span> · ROI <strong class="ltr">{{ pct(r.total.roi) }}</strong></p>
      <h2>{{ 'roi.byRep' | t }}</h2>
      <ng-container *ngTemplateOutlet="tbl; context: { $implicit: r.reps, id: 'rep-row' }" />
      <h2>{{ 'roi.byDoctor' | t }}</h2>
      <ng-container *ngTemplateOutlet="tbl; context: { $implicit: r.doctors, id: 'doctor-row' }" />
    }
    <ng-template #tbl let-lines let-id="id">
      @if (lines.length === 0) { <p class="muted">{{ 'roi.none' | t }}</p> }
      @else {
        <div class="scroll"><table class="tbl">
          <thead><tr><th>{{ 'roi.name' | t }}</th><th class="r">{{ 'roi.cost' | t }}</th><th class="r">{{ 'roi.current' | t }}</th><th class="r">{{ 'roi.previous' | t }}</th><th class="r">{{ 'roi.increase' | t }}</th><th class="r">ROI</th></tr></thead>
          <tbody>
            @for (l of lines; track l.id) {
              <tr [attr.data-testid]="id"><td>{{ l.name }}</td><td class="r ltr">{{ l.cost.toFixed(2) }}</td><td class="r ltr">{{ l.currentSales.toFixed(2) }}</td><td class="r ltr">{{ l.previousSales.toFixed(2) }}</td><td class="r ltr">{{ l.increase.toFixed(2) }}</td><td class="r ltr" data-testid="roi">{{ pct(l.roi) }}</td></tr>
            }
          </tbody>
        </table></div>
      }
    </ng-template>

    <section class="up" data-testid="sales">
      <h2>{{ 'roi.upload' | t }}</h2>
      <p class="muted small">{{ 'sales.format' | t }} <code class="ltr">{{ header }}</code> · {{ 'roi.monthHint' | t }}</p>
      <input type="file" accept=".csv,text/csv" (change)="pick($event)" data-testid="file" />
      <textarea pTextarea rows="5" [(ngModel)]="csv" (ngModelChange)="preview.set(null)" class="ltr" data-testid="csv"></textarea>
      @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e }}</p-message> }
      @if (notice(); as n) { <p-message severity="success" data-testid="notice">{{ n }}</p-message> }
      <div class="row">
        <p-button severity="secondary" [label]="'sales.check' | t" [disabled]="busy()" (onClick)="check()" data-testid="check" />
        <p-button [label]="'sales.upload' | t" [disabled]="busy() || !canUpload()" (onClick)="upload()" data-testid="upload-btn" />
      </div>
      @if (preview(); as p) {
        <p data-testid="summary"><strong>{{ p.valid }}</strong> {{ 'sales.valid' | t }} · <strong>{{ p.invalid }}</strong> {{ 'sales.invalid' | t }}</p>
        @for (r of p.rows; track r.line) { @if (r.error) { <p class="bad" data-testid="prow-error"><span class="ltr">{{ r.line }}</span> {{ r.pharmacyCode }}: {{ r.error }}</p> } }
      }
    </section>
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin-bottom: 0.75rem; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .bad { color: var(--p-red-600, #dc2626); }
    .up { display: grid; gap: 0.5rem; max-width: 46rem; margin-top: 1.5rem; }
    .row { display: flex; gap: 0.6rem; }
    .small { font-size: 0.85rem; }
    textarea { width: 100%; }
  `,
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
