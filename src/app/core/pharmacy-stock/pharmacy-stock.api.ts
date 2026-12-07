import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const MAX_ITEMS = 200;
export const MAX_QUANTITY = 1_000_000;

export interface StockLine { productId: string; code: string; nameEn: string; nameAr: string; quantity: number; recordedAt: string; visitId: string | null }
export interface StockHistoryRow { id: string; quantity: number; visitId: string | null; recordedBy: string | null; recordedAt: string }
export interface RecordResult { saved: number; duplicates: number }
export interface CountDraft { productId: string; code: string; nameEn: string; nameAr: string; quantity: number | null }

/** A count is a whole number from 0 up to one million. */
export const isQuantity = (n: number | null): boolean => n !== null && Number.isInteger(n) && n >= 0 && n <= MAX_QUANTITY;

export function validateCounts(rows: CountDraft[]): string | null {
  if (rows.length === 0) return 'pstock.err.none';
  if (rows.length > MAX_ITEMS) return 'pstock.err.many';
  return rows.every((r) => isQuantity(r.quantity)) ? null : 'pstock.err.quantity';
}

/** Adds a product to the draft unless it is already there (a product may appear once). */
export function addCount(rows: CountDraft[], p: { id: string; code: string; nameEn: string; nameAr: string }): CountDraft[] {
  return rows.some((r) => r.productId === p.id) ? rows : [...rows, { productId: p.id, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, quantity: null }];
}

@Injectable({ providedIn: 'root' })
export class PharmacyStockApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AppConfigService).value.apiBaseUrl}/pharmacy-stock`;

  latest(pharmacyId: string): Observable<StockLine[]> { return this.http.get<StockLine[]>(`${this.base}/${pharmacyId}`); }
  history(pharmacyId: string, productId: string): Observable<StockHistoryRow[]> { return this.http.get<StockHistoryRow[]>(`${this.base}/${pharmacyId}/products/${productId}`, { params: { take: 50 } }); }
  record(pharmacyId: string, rows: CountDraft[]): Observable<RecordResult> {
    return this.http.post<RecordResult>(this.base, { pharmacyId, visitId: null, items: rows.map((r) => ({ productId: r.productId, quantity: r.quantity, clientRecordId: crypto.randomUUID() })) });
  }
}
