import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { NOT_VISITED_TYPES, REPORTS, ReportFilters, ReportKey, ReportTable, ReportsApi, SALES_GROUPS, defaultFilters, validateFilters } from '../../core/reports/reports.api';

/** Management reports: choose one, set its filters, see the table, download it as CSV or print it. What a user sees is limited to their areas by the server. */
@Component({
  selector: 'app-reports',
  imports: [FormsModule, Button, Message, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'reports.title' | t }}</h1><p class="muted">{{ 'reports.subtitle' | t }}</p></div></header>

    <div class="tabs">
      @for (r of reports; track r.key) {
        <p-button size="small" [severity]="key() === r.key ? 'primary' : 'secondary'" [outlined]="key() !== r.key" [label]="'reports.' + r.key | t" (onClick)="choose(r.key)" [attr.data-testid]="'report-' + r.key" />
      }
    </div>

    <div class="filters" data-testid="filters">
      @if (has('period')) {
        <label>{{ 'reports.from' | t }} <input type="date" [(ngModel)]="f.from" class="ltr" data-testid="from" /></label>
        <label>{{ 'reports.to' | t }} <input type="date" [(ngModel)]="f.to" class="ltr" data-testid="to" /></label>
      }
      @if (has('groupBy')) {
        <label>{{ 'reports.groupBy' | t }}
          <select [(ngModel)]="f.groupBy" data-testid="group">@for (g of groups; track g) { <option [value]="g">{{ 'reports.group.' + g | t }}</option> }</select></label>
      }
      @if (has('type')) {
        <label>{{ 'reports.type' | t }}
          <select [(ngModel)]="f.type" data-testid="type">@for (t of types; track t) { <option [value]="t">{{ 'reports.kind.' + t | t }}</option> }</select></label>
      }
      @if (has('days')) { <label>{{ 'reports.days' | t }} <input type="number" min="1" max="730" [(ngModel)]="f.days" class="ltr small" data-testid="days" /></label> }
      @if (has('expiring')) { <label>{{ 'reports.expiring' | t }} <input type="number" min="0" max="3650" [(ngModel)]="f.expiringInDays" class="ltr small" data-testid="expiring" /></label> }
      <p-button size="small" [label]="'reports.run' | t" [disabled]="busy()" (onClick)="run()" data-testid="run" />
    </div>

    @if (error(); as e) { <p-message severity="error" data-testid="error">{{ e }}</p-message> }

    @if (table(); as t) {
      <section data-testid="result">
        <div class="row">
          <h2>{{ t.title }}</h2>
          <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-download" [label]="'reports.csv' | t" (onClick)="csv()" data-testid="csv" />
          <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-print" [label]="'orders.print' | t" (onClick)="print()" data-testid="print" />
        </div>
        @if (t.rows.length === 0) { <p class="muted" data-testid="empty">{{ 'reports.empty' | t }}</p> }
        @else {
          <div class="scroll">
            <table class="tbl">
              <thead><tr>@for (c of t.columns; track c) { <th [class.r]="numeric(t, $index)">{{ col(c) }}</th> }</tr></thead>
              <tbody>
                @for (r of t.rows; track $index) {
                  <tr data-testid="row">@for (v of r; track $index) { <td [class.r]="numeric(t, $index)" class="ltr">{{ cell(v) }}</td> }</tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }
  `,
  styles: `
    .tabs, .filters, .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: end; margin-bottom: 0.75rem; }
    .row { align-items: center; }
    .small { width: 6rem; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
  `,
})
export class Reports {
  private readonly api = inject(ReportsApi);
  private readonly i18n = inject(I18nService);
  protected readonly reports = REPORTS;
  protected readonly groups = SALES_GROUPS;
  protected readonly types = NOT_VISITED_TYPES;
  protected readonly key = signal<ReportKey>('sales');
  protected readonly table = signal<ReportTable | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected f: ReportFilters = defaultFilters(new Date().toISOString().slice(0, 10));

  protected has(name: string): boolean { return (REPORTS.find((r) => r.key === this.key())!.filters as readonly string[]).includes(name); }

  choose(k: ReportKey): void { this.key.set(k); this.table.set(null); this.error.set(null); }

  /** A column's name in the user's language; a column the texts do not know is shown as the server sent it. */
  protected col(c: string): string { const k = `report.col.${c}`; const t = this.i18n.t(k); return t === k ? c : t; }
  protected cell(v: unknown): string { return v === null || v === undefined ? '' : typeof v === 'boolean' ? this.i18n.t(v ? 'reports.yes' : 'reports.no') : String(v); }
  protected numeric(t: ReportTable, i: number): boolean { return t.rows.some((r) => typeof r[i] === 'number'); }

  run(): void {
    if (!this.valid()) return;
    this.busy.set(true);
    this.api.run(this.key(), this.f).subscribe({
      next: (t) => { this.table.set(t); this.busy.set(false); },
      error: (e: HttpErrorResponse) => this.fail(e),
    });
  }

  csv(): void {
    if (!this.valid()) return;
    this.api.csv(this.key(), this.f).subscribe({ next: (b) => this.save(b, `${this.key()}.csv`), error: (e: HttpErrorResponse) => this.fail(e) });
  }

  /** Opens the server's printable page in a new tab. */
  print(): void {
    if (!this.valid()) return;
    const tab = window.open('', '_blank');
    this.api.html(this.key(), this.f, this.i18n.lang()).subscribe({
      next: (b) => { const url = URL.createObjectURL(b); if (tab) tab.location.href = url; else window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60_000); },
      error: (e: HttpErrorResponse) => { tab?.close(); this.fail(e); },
    });
  }

  private valid(): boolean {
    const err = validateFilters(this.key(), this.f);
    this.error.set(err ? this.i18n.t(err) : null);
    return !err;
  }

  private save(b: Blob, name: string): void {
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  private fail(e: HttpErrorResponse): void {
    this.busy.set(false);
    this.error.set(e.status === 403 ? this.i18n.t('reports.err.forbidden') : this.i18n.t('orders.err.failed'));
  }
}
