import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const METRICS = ['value', 'visits', 'coverage'] as const;
export const EXPENSE_STATUSES = ['submitted', 'approved', 'rejected'] as const;
export const MAX_ROWS = 5000;
export const MAX_REASON = 500;
export const CSV_HEADER = 'rep_email,metric,amount';

export interface TargetLine { repId: string; repName: string; metric: string; amount: number; achieved: number; percent: number | null }
export interface TargetReport { periodStart: string; periodEnd: string; lines: TargetLine[] }
export interface TargetUploadRow { repEmail: string; metric: string; amount: number | null }
export interface TargetPreviewRow { line: number; repEmail: string | null; metric: string | null; amount: number | null; repId: string | null; existingAmount: number | null; error: string | null }
export interface TargetPreview { rows: TargetPreviewRow[]; valid: number; invalid: number; replaces: number }

export interface Expense {
  id: string; repId: string; repName: string; expenseTypeId: string; typeNameEn: string; typeNameAr: string; amount: number; expenseDate: string; description: string | null;
  receiptFileId: string; status: string; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null; createdAt: string;
}
export interface ExpensePage { items: Expense[]; total: number; totalAmount: number }

/** First and last day of a yyyy-mm month. Empty when the value is not a month. */
export function monthRange(ym: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}$/.test(ym)) return null;
  const [y, m] = ym.split('-').map(Number);
  if (m < 1 || m > 12) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${ym}-01`, end: `${ym}-${String(last).padStart(2, '0')}` };
}

/**
 * CSV text (header rep_email,metric,amount) as upload rows. Returns the first problem as an i18n key with its line number; the server checks the rest.
 * Amounts use a dot as the decimal mark.
 */
export function parseTargetCsv(csv: string): { rows: TargetUploadRow[]; error: string | null; line: number } {
  const lines = csv.split(/\r?\n/).map((l, i) => ({ text: l.trim(), n: i + 1 })).filter((l) => l.text);
  if (lines.length < 2) return { rows: [], error: 'targets.err.empty', line: 0 };
  if (lines[0].text.replace(/\s/g, '').toLowerCase() !== CSV_HEADER) return { rows: [], error: 'targets.err.header', line: lines[0].n };
  if (lines.length - 1 > MAX_ROWS) return { rows: [], error: 'targets.err.many', line: 0 };
  const rows: TargetUploadRow[] = [];
  for (const l of lines.slice(1)) {
    const p = l.text.split(',').map((x) => x.trim());
    if (p.length !== 3 || !p[0]) return { rows: [], error: 'targets.err.line', line: l.n };
    const amount = p[2] === '' ? null : Number(p[2]);
    if (amount !== null && !Number.isFinite(amount)) return { rows: [], error: 'targets.err.amount', line: l.n };
    rows.push({ repEmail: p[0], metric: p[1].toLowerCase(), amount });
  }
  return { rows, error: null, line: 0 };
}

export const achievedText = (l: TargetLine): string => (l.percent === null ? '' : `${l.percent.toFixed(0)}%`);

export function validateDecision(approve: boolean, reason: string): string | null {
  const r = reason.trim();
  if (!approve && !r) return 'expenses.err.reason';
  return r.length > MAX_REASON ? 'expenses.err.reasonLong' : null;
}

@Injectable({ providedIn: 'root' })
export class TargetsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  report(from: string, to: string): Observable<TargetReport> { return this.http.get<TargetReport>(`${this.base}/targets`, { params: new HttpParams().set('from', from).set('to', to) }); }
  preview(periodStart: string, periodEnd: string, rows: TargetUploadRow[]): Observable<TargetPreview> { return this.http.post<TargetPreview>(`${this.base}/targets/preview`, { periodStart, periodEnd, rows }); }
  upload(periodStart: string, periodEnd: string, rows: TargetUploadRow[]): Observable<number> { return this.http.post<number>(`${this.base}/targets/upload`, { periodStart, periodEnd, rows }); }
  expenses(status: string, skip: number, take: number): Observable<ExpensePage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    return this.http.get<ExpensePage>(`${this.base}/expenses`, { params: p });
  }
  decide(id: string, approve: boolean, reason: string): Observable<Expense> { return this.http.post<Expense>(`${this.base}/expenses/${id}/decision`, { approve, reason: reason.trim() || null }); }
}
