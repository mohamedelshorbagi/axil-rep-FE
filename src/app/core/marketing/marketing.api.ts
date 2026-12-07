import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export const MAX_ACTIVITY = 200;
export const MAX_DETAILS = 1000;
export const MAX_REASON = 500;
export const MAX_NOTE = 500;
export const MAX_AMOUNT = 100_000_000;
export const MAX_MONTHS = 36;
export const MAX_SALES_ROWS = 5000;
export const SALES_HEADER = 'pharmacy_code,month,amount';

export interface MarketingRequest {
  id: string; repId: string; repName: string; doctorId: string; doctorName: string; activity: string; details: string | null; plannedDate: string | null;
  requestedAmount: number; status: string; decidedBy: string | null; decidedAt: string | null; rejectReason: string | null; spentTotal: number; createdAt: string;
}
export interface MarketingPage { items: MarketingRequest[]; total: number }
export interface Spend { id: string; requestId: string; amount: number; spentOn: string; receiptFileId: string | null; note: string | null; createdAt: string }
export interface RequestDraft { doctorId: string; activity: string; details: string; plannedDate: string; requestedAmount: number | null }
export interface RoiLine { id: string; name: string; cost: number; currentSales: number; previousSales: number; increase: number; roi: number | null }
export interface RoiReport { from: string; to: string; previousFrom: string; previousTo: string; doctors: RoiLine[]; reps: RoiLine[]; total: RoiLine }
export interface SalesRow { pharmacyCode: string; month: string; amount: number | null }
export interface SalesPreview { rows: { line: number; pharmacyCode: string | null; month: string | null; amount: number | null; pharmacyId: string | null; error: string | null }[]; valid: number; invalid: number }

export const emptyDraft = (): RequestDraft => ({ doctorId: '', activity: '', details: '', plannedDate: '', requestedAmount: null });

/** At most two decimals and above zero. */
export const isMoney = (n: number | null): boolean => n !== null && Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT && Math.round(n * 100) / 100 === n;

export function validateDraft(d: RequestDraft): string | null {
  if (!d.doctorId) return 'marketing.err.doctor';
  const a = d.activity.trim();
  if (!a || a.length > MAX_ACTIVITY) return 'marketing.err.activity';
  if (d.details.trim().length > MAX_DETAILS) return 'marketing.err.details';
  return isMoney(d.requestedAmount) ? null : 'marketing.err.amount';
}

export function validateSpend(amount: number | null, note: string, spentOn: string): string | null {
  if (!isMoney(amount)) return 'marketing.err.amount';
  if (!spentOn) return 'marketing.err.spentOn';
  return note.trim().length > MAX_NOTE ? 'marketing.err.note' : null;
}

export function validateDecision(approve: boolean, reason: string): string | null {
  const r = reason.trim();
  if (!approve && !r) return 'marketing.err.reason';
  return r.length > MAX_REASON ? 'marketing.err.reasonLong' : null;
}

/** Whether the rep can still cancel (only pending), the manager decide (only pending) and the rep record spend (only approved). */
export const requestActions = (status: string) => ({ cancel: status === 'pending', decide: status === 'pending', spend: status === 'approved' });

/** Month inputs (yyyy-mm) give a range of at most 36 months, from not after to. */
export function validateRange(from: string, to: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(from) || !/^\d{4}-\d{2}$/.test(to)) return 'marketing.err.range';
  if (to < from) return 'marketing.err.order';
  const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5)) + 1;
  return months > MAX_MONTHS ? 'marketing.err.long' : null;
}

export const roiText = (r: number | null): string => (r === null ? '' : `${(r * 100).toFixed(1)}%`);

export function parseSalesCsv(csv: string): { rows: SalesRow[]; error: string | null; line: number } {
  const lines = csv.split(/\r?\n/).map((l, i) => ({ text: l.trim(), n: i + 1 })).filter((l) => l.text);
  if (lines.length < 2) return { rows: [], error: 'marketing.csv.empty', line: 0 };
  if (lines[0].text.replace(/\s/g, '').toLowerCase() !== SALES_HEADER) return { rows: [], error: 'marketing.csv.header', line: lines[0].n };
  if (lines.length - 1 > MAX_SALES_ROWS) return { rows: [], error: 'marketing.csv.many', line: 0 };
  const rows: SalesRow[] = [];
  for (const l of lines.slice(1)) {
    const p = l.text.split(',').map((x) => x.trim());
    if (p.length !== 3 || !p[0] || !p[1]) return { rows: [], error: 'marketing.csv.line', line: l.n };
    const amount = p[2] === '' ? null : Number(p[2]);
    if (amount !== null && !Number.isFinite(amount)) return { rows: [], error: 'marketing.csv.amount', line: l.n };
    rows.push({ pharmacyCode: p[0], month: p[1], amount });
  }
  return { rows, error: null, line: 0 };
}

@Injectable({ providedIn: 'root' })
export class MarketingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).value.apiBaseUrl}/marketing`;

  list(status: string, skip: number, take: number): Observable<MarketingPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    return this.http.get<MarketingPage>(`${this.base}/requests`, { params: p });
  }
  create(d: RequestDraft): Observable<MarketingRequest> {
    return this.http.post<MarketingRequest>(`${this.base}/requests`, {
      doctorId: d.doctorId, activity: d.activity.trim(), details: d.details.trim() || null, plannedDate: d.plannedDate || null, requestedAmount: d.requestedAmount, clientRequestId: crypto.randomUUID(),
    });
  }
  cancel(id: string): Observable<MarketingRequest> { return this.http.post<MarketingRequest>(`${this.base}/requests/${id}/cancel`, {}); }
  decide(id: string, approve: boolean, reason: string): Observable<MarketingRequest> { return this.http.post<MarketingRequest>(`${this.base}/requests/${id}/decision`, { approve, reason: reason.trim() || null }); }
  spends(id: string): Observable<Spend[]> { return this.http.get<Spend[]>(`${this.base}/requests/${id}/spend`); }
  addSpend(id: string, amount: number, spentOn: string, note: string): Observable<MarketingRequest> {
    return this.http.post<MarketingRequest>(`${this.base}/requests/${id}/spend`, { amount, spentOn, receiptFileId: null, note: note.trim() || null });
  }
  roi(from: string, to: string): Observable<RoiReport> { return this.http.get<RoiReport>(`${this.base}/roi`, { params: new HttpParams().set('from', from).set('to', to) }); }
  previewSales(rows: SalesRow[]): Observable<SalesPreview> { return this.http.post<SalesPreview>(`${this.base}/sales/preview`, rows); }
  uploadSales(rows: SalesRow[]): Observable<number> { return this.http.post<number>(`${this.base}/sales`, rows); }
}
