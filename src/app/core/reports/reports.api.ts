import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface ReportTable { title: string; columns: string[]; rows: (string | number | boolean | null)[][] }

/** The reports the server offers, with the filters each one takes. */
export const REPORTS = [
  { key: 'sales', path: 'sales', filters: ['period', 'groupBy'] },
  { key: 'visits', path: 'visits', filters: ['period'] },
  { key: 'flagged', path: 'flagged-checkins', filters: ['period'] },
  { key: 'notVisited', path: 'not-visited', filters: ['type', 'days'] },
  { key: 'stock', path: 'stock', filters: ['expiring'] },
] as const;
export type ReportKey = (typeof REPORTS)[number]['key'];
export const SALES_GROUPS = ['month', 'area', 'product'] as const;
export const NOT_VISITED_TYPES = ['doctor', 'pharmacy'] as const;

export interface ReportFilters { from: string; to: string; groupBy: string; type: string; days: number | null; expiringInDays: number | null }
export const defaultFilters = (today: string): ReportFilters => {
  const d = new Date(`${today}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1);
  return { from: d.toISOString().slice(0, 10), to: today, groupBy: 'month', type: 'doctor', days: 30, expiringInDays: null };
};

/** Null when the filters of this report are acceptable; otherwise an i18n key. */
export function validateFilters(key: ReportKey, f: ReportFilters): string | null {
  const r = REPORTS.find((x) => x.key === key)!;
  const has = (n: string) => (r.filters as readonly string[]).includes(n);
  if (has('period')) {
    if (!f.from || !f.to) return 'reports.err.period';
    if (f.from > f.to) return 'reports.err.order';
  }
  if (has('days') && (f.days === null || !Number.isInteger(f.days) || f.days < 1 || f.days > 730)) return 'reports.err.days';
  if (has('expiring') && f.expiringInDays !== null && (!Number.isInteger(f.expiringInDays) || f.expiringInDays < 0 || f.expiringInDays > 3650)) return 'reports.err.expiring';
  return null;
}

/** The query string the server expects for this report. Filters the report does not take are left out. */
export function reportParams(key: ReportKey, f: ReportFilters, format: '' | 'csv' | 'html', lang = ''): HttpParams {
  const r = REPORTS.find((x) => x.key === key)!;
  const has = (n: string) => (r.filters as readonly string[]).includes(n);
  let p = new HttpParams();
  if (has('period')) p = p.set('from', f.from).set('to', f.to);
  if (has('groupBy')) p = p.set('groupBy', f.groupBy);
  if (has('type')) p = p.set('type', f.type);
  if (has('days') && f.days !== null) p = p.set('days', f.days);
  if (has('expiring') && f.expiringInDays !== null) p = p.set('expiringInDays', f.expiringInDays);
  if (format) p = p.set('format', format);
  if (lang) p = p.set('lang', lang);
  return p;
}

@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;
  private path(key: ReportKey): string { return `${this.base}/reports/${REPORTS.find((x) => x.key === key)!.path}`; }

  run(key: ReportKey, f: ReportFilters): Observable<ReportTable> { return this.http.get<ReportTable>(this.path(key), { params: reportParams(key, f, '') }); }
  csv(key: ReportKey, f: ReportFilters): Observable<Blob> { return this.http.get(this.path(key), { params: reportParams(key, f, 'csv'), responseType: 'blob' }); }
  /** The same report as a printable page, in the user's language. */
  html(key: ReportKey, f: ReportFilters, lang: string): Observable<Blob> { return this.http.get(this.path(key), { params: reportParams(key, f, 'html', lang), responseType: 'blob' }); }
}
