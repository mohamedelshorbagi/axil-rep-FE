import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface AppNotification {
  id: string;
  eventType: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  refType: string | null;
  refId: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Order of the backend's SmsStatus enum, which it sends as a number. */
export const SMS_STATUSES = ['queued', 'sent', 'delivered', 'failed'] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];
type RawStatus = number | string;

export const smsStatus = (v: RawStatus): SmsStatus =>
  typeof v === 'number' ? (SMS_STATUSES[v] ?? 'queued') : ((v.toLowerCase() as SmsStatus) ?? 'queued');

export interface SmsMessage {
  id: string;
  recipientPhone: string;
  eventType: string;
  status: RawStatus;
  error: string | null;
  attempts: number;
  createdAt: string;
}
export interface SmsPage { items: SmsMessage[]; total: number }
export interface SmsCount { eventType: string; status: RawStatus; count: number }

export interface SmsReportRow { eventType: string; queued: number; sent: number; delivered: number; failed: number; total: number }

/** One row per event type, one column per status, alphabetically. */
export function reportRows(counts: readonly SmsCount[]): SmsReportRow[] {
  const rows = new Map<string, SmsReportRow>();
  for (const c of counts) {
    const row = rows.get(c.eventType) ?? { eventType: c.eventType, queued: 0, sent: 0, delivered: 0, failed: 0, total: 0 };
    row[smsStatus(c.status)] += c.count;
    row.total += c.count;
    rows.set(c.eventType, row);
  }
  return [...rows.values()].sort((a, b) => a.eventType.localeCompare(b.eventType));
}

/** The whole of both days, in UTC. Empty dates are left out. */
export function dayRange(from: string, to: string): HttpParams {
  let p = new HttpParams();
  if (from) p = p.set('from', `${from}T00:00:00Z`);
  if (to) p = p.set('to', `${to}T23:59:59Z`);
  return p;
}

@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  /** Unread notifications of the signed-in user, shown as the menu badge. */
  readonly unread = signal(0);

  refreshUnread(): void {
    this.http.get<{ count: number }>(`${this.base}/notifications/unread-count`).subscribe({
      next: (r) => this.unread.set(r.count),
      // The badge is a hint only: a failed refresh keeps the last known number.
      error: () => undefined,
    });
  }

  list(unreadOnly: boolean, take: number): Observable<AppNotification[]> {
    return this.http.get<AppNotification[]>(`${this.base}/notifications`, { params: new HttpParams().set('unreadOnly', unreadOnly).set('take', take) });
  }

  markRead(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/notifications/${id}/read`, {}).pipe(tap(() => this.unread.update((n) => Math.max(n - 1, 0))));
  }

  markAllRead(): Observable<{ marked: number }> {
    return this.http.post<{ marked: number }>(`${this.base}/notifications/read-all`, {}).pipe(tap(() => this.unread.set(0)));
  }

  smsReport(from: string, to: string): Observable<SmsCount[]> {
    return this.http.get<SmsCount[]>(`${this.base}/sms/report`, { params: dayRange(from, to) });
  }

  smsFailed(from: string, to: string, skip: number, take: number): Observable<SmsPage> {
    return this.http.get<SmsPage>(`${this.base}/sms/messages`, { params: dayRange(from, to).set('status', 'failed').set('skip', skip).set('take', take) });
  }

  resend(id: string): Observable<SmsMessage> {
    return this.http.post<SmsMessage>(`${this.base}/sms/messages/${id}/resend`, {});
  }
}
