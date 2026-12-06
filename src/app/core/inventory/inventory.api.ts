import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface StockLevel {
  productId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  onHand: number;
  reserved: number;
  available: number;
  minUnits: number | null;
  low: boolean;
}

export interface StockLevelPage { items: StockLevel[]; total: number }

export interface StockBatch {
  id: string;
  productId: string;
  batchNo: string;
  expiryDate: string;
  units: number;
  expired: boolean;
}

export interface StockMovement {
  id: number;
  batchId: string;
  batchNo: string;
  productId: string;
  type: string;
  units: number;
  refType: string | null;
  refId: string | null;
  userId: string | null;
  note: string | null;
  at: string;
}

export interface StockMovementPage { items: StockMovement[]; total: number }

export interface ReceiveRequest { productId: string; batchNo: string; expiryDate: string; units: number; note: string | null }

export const MAX_NOTE = 500;
export const MAX_BATCH_NO = 100;
export const MAX_UNITS = 1_000_000;
export const MOVEMENT_TYPES = ['receipt', 'issue', 'adjustment', 'return_in', 'write_off'] as const;
/** A batch that expires within this many days is flagged as expiring soon. */
export const EXPIRY_WARNING_DAYS = 90;

export type ExpiryState = 'expired' | 'soon' | 'ok';

/** Whole days from today (local date, `yyyy-MM-dd`) to the expiry date; negative once it has passed. */
export function daysToExpiry(expiry: string, today: Date = new Date()): number {
  const [y, m, d] = expiry.split('-').map(Number);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

export function expiryState(expiry: string, today: Date = new Date()): ExpiryState {
  const days = daysToExpiry(expiry, today);
  return days < 0 ? 'expired' : days <= EXPIRY_WARNING_DAYS ? 'soon' : 'ok';
}

/** Translation key of what is wrong with a receipt, or null when it can be sent. Mirrors the server rules. */
export function validateReceive(r: { batchNo: string; expiryDate: string; units: number | null; note: string }, today: Date = new Date()): string | null {
  if (!r.batchNo.trim()) return 'stock.err.batch';
  if (r.batchNo.trim().length > MAX_BATCH_NO) return 'stock.err.batchLong';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.expiryDate)) return 'stock.err.expiry';
  if (daysToExpiry(r.expiryDate, today) < 0) return 'stock.err.expired';
  return validateUnits(r.units, false) ?? validateNote(r.note, false);
}

/** `allowZero` is for a count, where 0 is a real answer. */
export function validateUnits(units: number | null, allowZero: boolean): string | null {
  if (units === null || !Number.isInteger(units)) return 'stock.err.units';
  if (units < (allowZero ? 0 : 1)) return 'stock.err.units';
  return units > MAX_UNITS ? 'stock.err.unitsMax' : null;
}

export function validateNote(note: string, required: boolean): string | null {
  const n = note.trim();
  if (required && !n) return 'stock.err.note';
  return n.length > MAX_NOTE ? 'stock.err.noteLong' : null;
}

const csvCell = (v: string | number): string => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The stock list as CSV text (Excel opens it). `header` holds the translated column names. */
export function stockCsv(rows: readonly StockLevel[], header: readonly string[], lang: string): string {
  const lines = [header.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push([r.code, lang === 'ar' ? r.nameAr : r.nameEn, r.onHand, r.reserved, r.available, r.minUnits ?? '', r.low ? 1 : 0].map(csvCell).join(','));
  }
  return '﻿' + lines.join('\r\n');
}

@Injectable({ providedIn: 'root' })
export class InventoryApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  stock(search: string, lowOnly: boolean, skip: number, take: number): Observable<StockLevelPage> {
    let params = new HttpParams().set('skip', skip).set('take', take);
    if (search.trim()) params = params.set('search', search.trim());
    if (lowOnly) params = params.set('lowOnly', true);
    return this.http.get<StockLevelPage>(`${this.base}/inventory/stock`, { params });
  }

  batches(productId: string): Observable<StockBatch[]> {
    return this.http.get<StockBatch[]>(`${this.base}/inventory/stock/${productId}/batches`, { params: new HttpParams().set('includeEmpty', true) });
  }

  movements(productId: string | null, skip: number, take: number): Observable<StockMovementPage> {
    let params = new HttpParams().set('skip', skip).set('take', take);
    if (productId) params = params.set('productId', productId);
    return this.http.get<StockMovementPage>(`${this.base}/inventory/movements`, { params });
  }

  receive(r: ReceiveRequest): Observable<StockBatch> {
    return this.http.post<StockBatch>(`${this.base}/inventory/receive`, r);
  }

  count(batchId: string, newUnits: number, note: string): Observable<StockBatch> {
    return this.http.post<StockBatch>(`${this.base}/inventory/count`, { batchId, newUnits, note });
  }

  writeOff(batchId: string, units: number, note: string): Observable<StockBatch> {
    return this.http.post<StockBatch>(`${this.base}/inventory/write-off`, { batchId, units, note });
  }

  setMinLevel(productId: string, minUnits: number): Observable<StockLevel> {
    return this.http.put<StockLevel>(`${this.base}/inventory/stock/${productId}/min-level`, { minUnits });
  }
}
