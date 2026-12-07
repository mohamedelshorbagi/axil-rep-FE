import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface ForecastRow { period: string; productId: string; productCode: string; nameEn: string; nameAr: string; quantity: number }
export interface ForecastItem { productCode: string; quantity: number }
export interface ForecastResult { period: string; created: number; updated: number }
export interface SalesPreviewRow { line: number; employeeEmail: string | null; month: string | null; productCode: string | null; quantity: number | null; amount: number | null; replaces: boolean; error: string | null }
export interface SalesPreview { rows: SalesPreviewRow[]; valid: number; invalid: number; replaces: number }
export interface SalesImport { id: string; fileName: string | null; rowCount: number; uploadedByName: string | null; createdAt: string }
export interface SalesImportResult { importId: string; rows: number; replaced: number }

export const MAX_FORECAST_ITEMS = 500;
export const MAX_UPLOAD_ROWS = 5000;
export const CSV_HEADER = 'employee_email,month,product_code,quantity,amount';

/** The first day of the month for a yyyy-mm value from a month picker. */
export const firstOfMonth = (ym: string): string => (/^\d{4}-\d{2}$/.test(ym) ? `${ym}-01` : '');

/**
 * Lines of "product_code, quantity" (comma, semicolon or tab) as forecast items. Returns the items and, for the first bad line, an i18n key and its number.
 */
export function parseForecastLines(text: string): { items: ForecastItem[]; error: string | null; line: number } {
  const items: ForecastItem[] = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const parts = raw.split(/[,;\t]/).map((p) => p.trim());
    if (parts.length !== 2 || !parts[0]) return { items: [], error: 'forecast.err.line', line: i + 1 };
    if (!/^\d+$/.test(parts[1]) || Number(parts[1]) > 100_000_000) return { items: [], error: 'forecast.err.qty', line: i + 1 };
    const code = parts[0].toUpperCase();
    if (seen.has(code)) return { items: [], error: 'forecast.err.dup', line: i + 1 };
    seen.add(code);
    items.push({ productCode: parts[0], quantity: Number(parts[1]) });
  }
  if (items.length === 0) return { items, error: 'forecast.err.none', line: 0 };
  if (items.length > MAX_FORECAST_ITEMS) return { items: [], error: 'forecast.err.many', line: 0 };
  return { items, error: null, line: 0 };
}

/** Null when the pasted or loaded CSV looks usable: it has the header and at least one row, and is not over the row limit. Keys are i18n keys. */
export function checkCsv(csv: string): string | null {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return 'sales.err.empty';
  if (lines[0].replace(/\s/g, '').toLowerCase() !== CSV_HEADER) return 'sales.err.header';
  if (lines.length - 1 > MAX_UPLOAD_ROWS) return 'sales.err.many';
  return null;
}

@Injectable({ providedIn: 'root' })
export class ForecastApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  list(from: string, to: string): Observable<ForecastRow[]> {
    let p = new HttpParams();
    if (from) p = p.set('from', from);
    if (to) p = p.set('to', to);
    return this.http.get<ForecastRow[]>(`${this.base}/forecast`, { params: p });
  }
  set(period: string, items: ForecastItem[]): Observable<ForecastResult> { return this.http.put<ForecastResult>(`${this.base}/forecast`, { period, items }); }
  preview(fileName: string, csv: string): Observable<SalesPreview> { return this.http.post<SalesPreview>(`${this.base}/employee-sales/preview`, { fileName, csv }); }
  upload(fileName: string, csv: string): Observable<SalesImportResult> { return this.http.post<SalesImportResult>(`${this.base}/employee-sales/upload`, { fileName, csv }); }
  imports(): Observable<SalesImport[]> { return this.http.get<SalesImport[]>(`${this.base}/employee-sales/imports`); }
}
