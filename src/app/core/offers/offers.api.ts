import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const OFFER_STATUSES = ['draft', 'sent', 'cancelled'] as const;
export const OFFER_CHANNELS = ['push', 'push_sms'] as const;
export const MAX_TITLE = 200;
export const MAX_BODY = 1000;

export interface Offer {
  id: string; titleEn: string; titleAr: string; bodyEn: string | null; bodyAr: string | null; startsAt: string; endsAt: string; channel: string; areaId: string | null;
  smsEstimatedCount: number | null; smsEstimatedCost: number | null; status: string; sentAt: string | null; createdAt: string;
}
export interface OfferInput { titleEn: string; titleAr: string; bodyEn: string | null; bodyAr: string | null; startsAt: string; endsAt: string; channel: string; areaId: string | null }
export interface OfferPreview { recipients: number; smsCount: number; smsCostPerMessage: number; smsEstimatedCost: number }
export interface OfferSendResult { offer: Offer; notified: number; failed: number; smsAttempted: number }

export interface PointsSummary { pharmacyId: string; balance: number; balanceEgp: number; egpPerPoint: number; pointValueEgp: number; expiryMonths: number; nextExpiry: string | null }
export interface LedgerEntry { id: number; type: string; points: number; refType: string | null; refId: string | null; expiresAt: string | null; note: string | null; createdAt: string }
export interface LedgerPage { items: LedgerEntry[]; total: number }

/** The offer form as typed: local date-times from the picker (yyyy-MM-ddTHH:mm). */
export interface OfferDraft { titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; startsAt: string; endsAt: string; channel: string; areaId: string }
export const emptyDraft = (): OfferDraft => ({ titleEn: '', titleAr: '', bodyEn: '', bodyAr: '', startsAt: '', endsAt: '', channel: 'push', areaId: '' });

export function toDraft(o: Offer): OfferDraft {
  const local = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  return { titleEn: o.titleEn, titleAr: o.titleAr, bodyEn: o.bodyEn ?? '', bodyAr: o.bodyAr ?? '', startsAt: local(o.startsAt), endsAt: local(o.endsAt), channel: o.channel, areaId: o.areaId ?? '' };
}

/** Null when the draft can be saved; otherwise an i18n key. */
export function validateOffer(d: OfferDraft): string | null {
  if (!d.titleEn.trim() || !d.titleAr.trim() || d.titleEn.trim().length > MAX_TITLE || d.titleAr.trim().length > MAX_TITLE) return 'offers.err.titles';
  if (d.bodyEn.trim().length > MAX_BODY || d.bodyAr.trim().length > MAX_BODY) return 'offers.err.body';
  if (!d.startsAt || !d.endsAt) return 'offers.err.dates';
  if (new Date(d.endsAt).getTime() <= new Date(d.startsAt).getTime()) return 'offers.err.order';
  if (!(OFFER_CHANNELS as readonly string[]).includes(d.channel)) return 'offers.err.channel';
  return null;
}

export const toInput = (d: OfferDraft): OfferInput => ({
  titleEn: d.titleEn.trim(), titleAr: d.titleAr.trim(), bodyEn: d.bodyEn.trim() || null, bodyAr: d.bodyAr.trim() || null,
  startsAt: new Date(d.startsAt).toISOString(), endsAt: new Date(d.endsAt).toISOString(), channel: d.channel, areaId: d.areaId || null,
});

/** What the manager may do with an offer in each state. */
export const offerActions = (status: string) => ({ edit: status === 'draft', remove: status === 'draft', preview: status === 'draft', send: status === 'draft', cancel: status !== 'cancelled' });

@Injectable({ providedIn: 'root' })
export class OffersApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  list(status: string): Observable<Offer[]> { return this.http.get<Offer[]>(`${this.base}/desk/offers`, { params: status ? new HttpParams().set('status', status) : undefined }); }
  create(i: OfferInput): Observable<Offer> { return this.http.post<Offer>(`${this.base}/desk/offers`, i); }
  update(id: string, i: OfferInput): Observable<Offer> { return this.http.put<Offer>(`${this.base}/desk/offers/${id}`, i); }
  remove(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/desk/offers/${id}`); }
  preview(id: string): Observable<OfferPreview> { return this.http.get<OfferPreview>(`${this.base}/desk/offers/${id}/preview`); }
  send(id: string): Observable<OfferSendResult> { return this.http.post<OfferSendResult>(`${this.base}/desk/offers/${id}/send`, {}); }
  cancel(id: string): Observable<Offer> { return this.http.post<Offer>(`${this.base}/desk/offers/${id}/cancel`, {}); }
  active(): Observable<Offer[]> { return this.http.get<Offer[]>(`${this.base}/offers/active`); }
  points(): Observable<PointsSummary> { return this.http.get<PointsSummary>(`${this.base}/points`); }
  ledger(skip: number, take: number): Observable<LedgerPage> { return this.http.get<LedgerPage>(`${this.base}/points/ledger`, { params: new HttpParams().set('skip', skip).set('take', take) }); }
}
