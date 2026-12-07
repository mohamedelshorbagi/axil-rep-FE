import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { CSV_HEADER, ForecastApi, SalesImport, SalesPreview, checkCsv } from '../../core/forecast/forecast.api';

/** Monthly sales per employee, uploaded as CSV. The file is checked first: every row is shown with its problem, and nothing is saved until all rows are good. */
@Component({
  selector: 'app-employee-sales',
  imports: [FormsModule, DatePipe, Button, Message, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'sales.title' | t }}</h1><p class="muted">{{ 'sales.subtitle' | t }}</p></div></header>

    <section class="up" data-testid="upload">
      <p class="muted small">{{ 'sales.format' | t }} <code class="ltr">{{ header }}</code></p>
      <input type="file" accept=".csv,text/csv" (change)="pick($event)" data-testid="file" />
      <textarea pTextarea rows="8" [(ngModel)]="csv" (ngModelChange)="changed()" class="ltr" data-testid="csv"></textarea>
      @if (error(); as e) { <p-message severity="error" data-testid="error">{{ e }}</p-message> }
      @if (notice(); as n) { <p-message severity="success" data-testid="notice">{{ n }}</p-message> }
      <div class="row">
        <p-button severity="secondary" [label]="'sales.check' | t" [disabled]="busy()" (onClick)="check()" data-testid="check" />
        <p-button [label]="'sales.upload' | t" [disabled]="busy() || !canUpload()" (onClick)="upload()" data-testid="upload-btn" />
      </div>
    </section>

    @if (preview(); as p) {
      <section data-testid="preview">
        <p data-testid="summary"><strong>{{ p.valid }}</strong> {{ 'sales.valid' | t }} · <strong>{{ p.invalid }}</strong> {{ 'sales.invalid' | t }} · <strong>{{ p.replaces }}</strong> {{ 'sales.replaces' | t }}</p>
        <div class="scroll">
          <table class="tbl">
            <thead><tr><th>#</th><th>{{ 'sales.email' | t }}</th><th>{{ 'sales.month' | t }}</th><th>{{ 'stock.code' | t }}</th><th class="r">{{ 'forecast.qty' | t }}</th><th class="r">{{ 'sales.amount' | t }}</th><th></th></tr></thead>
            <tbody>
              @for (r of p.rows; track r.line) {
                <tr [class.bad]="r.error" data-testid="prow">
                  <td class="ltr">{{ r.line }}</td><td class="ltr">{{ r.employeeEmail }}</td><td class="ltr">{{ r.month }}</td><td class="ltr">{{ r.productCode }}</td>
                  <td class="r ltr">{{ r.quantity }}</td><td class="r ltr">{{ r.amount }}</td>
                  <td data-testid="prow-note">{{ r.error ?? (r.replaces ? ('sales.willReplace' | t) : '') }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }

    <h2>{{ 'sales.history' | t }}</h2>
    @if (imports().length === 0) { <p class="muted" data-testid="no-imports">{{ 'sales.noImports' | t }}</p> }
    <ul class="hist">
      @for (i of imports(); track i.id) {
        <li data-testid="import"><span class="ltr">{{ i.createdAt | date: 'short' }}</span> · {{ i.fileName ?? '-' }} · {{ i.rowCount }} {{ 'sales.rows' | t }} · {{ i.uploadedByName }}</li>
      }
    </ul>
  `,
  styles: `
    .up { display: grid; gap: 0.5rem; max-width: 46rem; margin-bottom: 1rem; }
    textarea { width: 100%; }
    .row { display: flex; gap: 0.6rem; }
    .small { font-size: 0.85rem; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .bad td { color: var(--p-red-600, #dc2626); }
  `,
})
export class EmployeeSales implements OnInit {
  private readonly api = inject(ForecastApi);
  private readonly i18n = inject(I18nService);
  protected readonly header = CSV_HEADER;
  protected readonly preview = signal<SalesPreview | null>(null);
  protected readonly imports = signal<SalesImport[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected csv = '';
  protected fileName = '';

  ngOnInit(): void { this.loadImports(); }

  /** Upload is allowed only for a checked file with no bad rows; editing the text makes the check stale. */
  protected canUpload(): boolean { const p = this.preview(); return !!p && p.invalid === 0 && p.valid > 0; }

  protected changed(): void { this.preview.set(null); this.notice.set(null); }

  pick(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.fileName = file.name;
    const r = new FileReader();
    r.onload = () => { this.csv = String(r.result ?? ''); this.changed(); };
    r.readAsText(file);
  }

  check(): void {
    this.notice.set(null);
    const bad = checkCsv(this.csv);
    if (bad) { this.preview.set(null); return this.error.set(this.i18n.t(bad)); }
    this.error.set(null);
    this.busy.set(true);
    this.api.preview(this.fileName, this.csv).subscribe({
      next: (p) => { this.preview.set(p); this.busy.set(false); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.error.set(this.msg(e)); },
    });
  }

  upload(): void {
    if (!this.canUpload()) return;
    this.busy.set(true);
    this.api.upload(this.fileName, this.csv).subscribe({
      next: (r) => {
        this.busy.set(false); this.preview.set(null); this.csv = ''; this.fileName = ''; this.error.set(null);
        this.notice.set(this.i18n.t('sales.uploaded').replace('{n}', String(r.rows)).replace('{r}', String(r.replaced)));
        this.loadImports();
      },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.error.set(this.msg(e)); },
    });
  }

  private msg(e: HttpErrorResponse): string { return (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed'); }
  private loadImports(): void { this.api.imports().subscribe({ next: (i) => this.imports.set(i), error: () => this.imports.set([]) }); }
}
