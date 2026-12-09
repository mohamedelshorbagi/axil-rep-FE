import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { CSV_HEADER, TargetPreview, TargetReport, TargetUploadRow, TargetsApi, achievedText, monthRange, parseTargetCsv } from '../../core/targets/targets.api';

/** Targets per rep for a month (value, visits, coverage) with what each has achieved. Managers (targets.manage) upload a CSV: it is checked first and saved only when every row is good. */
@Component({
  selector: 'app-targets',
  imports: [FormsModule, Button, Message, Textarea, TPipe],
  templateUrl: './targets.html',
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; margin-bottom: 0.75rem; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.35rem 0.5rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .bad td { color: var(--p-red-600, #dc2626); }
    .up { display: grid; gap: 0.5rem; max-width: 46rem; margin-top: 1.5rem; }
    .row { display: flex; gap: 0.6rem; }
    .small { font-size: 0.85rem; }
    textarea { width: 100%; }
  `,
})
export class Targets implements OnInit {
  private readonly api = inject(TargetsApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  protected readonly header = CSV_HEADER;
  protected readonly canManage = () => this.auth.hasPermission('targets.manage');
  protected readonly report = signal<TargetReport | null>(null);
  protected readonly preview = signal<TargetPreview | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected month = new Date().toISOString().slice(0, 7);
  protected csv = '';
  private rows: TargetUploadRow[] = [];

  protected pct(l: Parameters<typeof achievedText>[0]): string { return achievedText(l); }
  protected canUpload(): boolean { const p = this.preview(); return !!p && p.invalid === 0 && p.valid > 0; }

  ngOnInit(): void { this.load(); }
  changed(): void { this.preview.set(null); }
  staleCheck(): void { this.preview.set(null); this.notice.set(null); }

  load(): void {
    const r = monthRange(this.month);
    if (!r) return;
    this.api.report(r.start, r.end).subscribe({ next: (x) => { this.report.set(x); this.loadFailed.set(false); }, error: () => this.loadFailed.set(true) });
  }

  pick(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => { this.csv = String(rd.result ?? ''); this.staleCheck(); };
    rd.readAsText(file);
  }

  check(): void {
    this.notice.set(null);
    const r = monthRange(this.month);
    if (!r) return this.formError.set(this.i18n.t('forecast.err.month'));
    const p = parseTargetCsv(this.csv);
    if (p.error) { this.preview.set(null); return this.formError.set(`${this.i18n.t(p.error)}${p.line ? ` (${p.line})` : ''}`); }
    this.formError.set(null); this.rows = p.rows; this.busy.set(true);
    this.api.preview(r.start, r.end, p.rows).subscribe({
      next: (x) => { this.preview.set(x); this.busy.set(false); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(this.msg(e)); },
    });
  }

  upload(): void {
    const r = monthRange(this.month);
    if (!r || !this.canUpload()) return;
    this.busy.set(true);
    this.api.upload(r.start, r.end, this.rows).subscribe({
      next: (n) => { this.busy.set(false); this.preview.set(null); this.csv = ''; this.notice.set({ severity: 'success', text: this.i18n.t('targets.uploaded').replace('{n}', String(n)) }); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.formError.set(this.msg(e)); },
    });
  }

  private msg(e: HttpErrorResponse): string { return (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed'); }
}
