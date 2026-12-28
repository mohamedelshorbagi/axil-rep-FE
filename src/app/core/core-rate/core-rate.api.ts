import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

export interface CoreRateEmployee { userId: string; name: string; role: string; canSetTarget: boolean }
export interface CoreRateRow {
  userId: string; name: string; role: string; actual: number; target: number; workingDays: number;
  averagePerWorkingDay: number | null; achievement: number | null; canSetTarget: boolean;
}
export interface CoreRateReport { period: Period; from: string; to: string; rows: CoreRateRow[] }
export interface CoreRateTargets {
  defaults: { effectiveFrom: string; visitsPerDay: number }[];
  days: { day: string; target: number; override: boolean }[];
}

@Injectable({ providedIn: 'root' })
export class CoreRateApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  private params(period: Period, date: string, userId: string): HttpParams {
    let p = new HttpParams().set('period', period).set('date', date);
    if (userId) p = p.set('userId', userId);
    return p;
  }

  employees(): Observable<CoreRateEmployee[]> { return this.http.get<CoreRateEmployee[]>(`${this.base}/core-rate/employees`); }
  report(period: Period, date: string, userId: string): Observable<CoreRateReport> {
    return this.http.get<CoreRateReport>(`${this.base}/core-rate`, { params: this.params(period, date, userId) });
  }
  xlsx(period: Period, date: string, userId: string, lang: string): Observable<Blob> {
    return this.http.get(`${this.base}/core-rate`, { params: this.params(period, date, userId).set('format', 'xlsx').set('lang', lang), responseType: 'blob' });
  }
  /** The path of the printable page; the print service adds the language. */
  printPath(period: Period, date: string, userId: string): string { return `/core-rate?${this.params(period, date, userId).set('format', 'html')}`; }
  targets(userId: string, from: string, to: string): Observable<CoreRateTargets> {
    return this.http.get<CoreRateTargets>(`${this.base}/core-rate/targets/${userId}`, { params: new HttpParams().set('from', from).set('to', to) });
  }
  setDefault(userId: string, effectiveFrom: string, visitsPerDay: number): Observable<unknown> {
    return this.http.put(`${this.base}/core-rate/targets/${userId}/default`, { effectiveFrom, visitsPerDay });
  }
  setDay(userId: string, day: string, visits: number): Observable<unknown> { return this.http.put(`${this.base}/core-rate/targets/${userId}/days/${day}`, { visits }); }
  clearDay(userId: string, day: string): Observable<unknown> { return this.http.delete(`${this.base}/core-rate/targets/${userId}/days/${day}`); }
}
