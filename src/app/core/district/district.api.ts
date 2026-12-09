import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const JOINT_STATUSES = ['pending', 'confirmed'] as const;
export const MAX_REASON = 500;

export interface DashboardRep { repId: string; repName: string; planned: number; done: number; doctors: number; covered: number; offSchedule: number; samples: number; lastSync: string | null }
export interface DistrictDashboard {
  month: string; repCount: number; doctorCount: number;
  adherence: { done: number; planned: number; previousPct: number | null };
  coverage: { covered: number; total: number; previousPct: number | null };
  offSchedule: { count: number; previous: number | null };
  samplesGiven: { units: number; products: number; pendingRequests: number };
  visitsPerDay: { day: string; planned: number; done: number }[];
  coverageByClass: { classCode: string; covered: number; total: number }[];
  /** Sales over the whole calendar quarter that holds the month. */
  sales: { elapsedDays: number; periodDays: number; lines: { name: string; actual: number; target: number }[] };
  /** Small trend lines for the five figures, oldest first. */
  trends: { adherence: number[]; coverage: number[]; offSchedule: number[]; samples: number[]; sales: number[] };
  weekPlans: { week: number; dueDate: string | null; rows: WeekPlanRow[] };
  waiting: WaitingItem[];
  reps: DashboardRep[];
}

export type WeekPlanStatus = 'approved' | 'waiting' | 'sent_back' | 'not_sent';
export interface WeekPlanRow { repId: string; repName: string; status: WeekPlanStatus; visits: number | null }
export type WaitingKind = 'plan' | 'expense' | 'marketing' | 'samples' | 'joint';
export interface WaitingItem { kind: WaitingKind; repName: string; text: string; link: string }

export interface JointVisit { id: string; repId: string; repName: string; doctorName: string; requestedFor: string; reason: string | null; status: string; proposedFor: string | null }
export interface JointPage { items: JointVisit[]; total: number }

export interface SampleProduct { id: string; code: string; name: string }
export interface AllocationRep { repId: string; repName: string; units: Record<string, number> }
export interface AllocationBatch { productId: string; batch: string; expiry: string; available: number }
export interface Allocation { month: string; products: SampleProduct[]; reps: AllocationRep[]; batches: AllocationBatch[] }
export interface AllocationRow { repId: string; productId: string; units: number }

export interface SampleRequest { id: string; repId: string; repName: string; productId: string; productName: string; units: number; reason: string | null; leftInBag: number; status: string; decidedAt: string | null; rejectReason: string | null }
export interface SampleRequestPage { items: SampleRequest[]; total: number }
export interface SamplesReport {
  from: string; to: string;
  byProduct: { productId: string; name: string; units: number }[];
  byRep: { repId: string; repName: string; units: number; doctors: number; signedPct: number }[];
}

export interface LinkedPharmacy { id: string; systemCode: string; name: string; areaName: string | null; governorate: string | null; address: string | null; addedBy: string | null; phone: string | null; appRegistered: boolean; doctors: string[]; lastMonthSales: number | null }
export interface PharmacyArea { id: string; name: string; governorate: string }
export interface NewPharmacy { name: string; areaId: string; address: string; phone: string | null }

/** What is wrong with a new pharmacy form, as an i18n key, or null when it can be sent. */
export function validatePharmacy(p: { name: string; areaId: string; address: string; phone: string }): string | null {
  if (!p.name.trim() || p.name.trim().length > 120) return 'district.pharm.errName';
  if (!p.areaId) return 'district.pharm.errArea';
  if (!p.address.trim() || p.address.trim().length > 200) return 'district.pharm.errAddress';
  if (p.phone.trim() && !/^[0-9+ -]{7,20}$/.test(p.phone.trim())) return 'district.pharm.errPhone';
  return null;
}

export interface LinkedPharmacyPage { items: LinkedPharmacy[]; total: number }

/** Whole-number percentage, or null when there is nothing to divide by. */
export const pct = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Sales at the current daily rate carried to the end of the period. */
export const forecast = (actual: number, elapsedDays: number, periodDays: number): number => (elapsedDays > 0 ? (actual / elapsedDays) * periodDays : 0);

/** Share of the target the forecast reaches (1 = on target), or null without a target. */
export const forecastShare = (actual: number, target: number, elapsedDays: number, periodDays: number): number | null =>
  target > 0 ? forecast(actual, elapsedDays, periodDays) / target : null;

/** Traffic-light tone for a share of target: on or above target, within 10%, or further behind. */
export const shareTone = (share: number | null): 'ok' | 'warn' | 'bad' | 'none' => (share === null ? 'none' : share >= 1 ? 'ok' : share >= 0.9 ? 'warn' : 'bad');

/** The calendar quarter (1 to 4) of a YYYY-MM month. */
export const quarterOf = (month: string): number => Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1;

/** The month before a YYYY-MM month. */
export function previousMonth(month: string): string {
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The three figures of a week's plans: approved, waiting for the manager, and not sent yet. */
export function weekCounts(rows: WeekPlanRow[]): { approved: number; waiting: number; notSent: number } {
  return { approved: rows.filter((r) => r.status === 'approved').length, waiting: rows.filter((r) => r.status === 'waiting').length, notSent: rows.filter((r) => r.status === 'not_sent').length };
}

/** The index of the day with the fewest visits done, leaving out the last day because it is usually still running. -1 when there is no past day. */
export function lowestDay(days: { done: number }[]): number {
  const past = days.slice(0, -1);
  return past.length === 0 ? -1 : past.reduce((best, d, i) => (d.done < past[best].done ? i : best), 0);
}

/** The doctor class with the lowest coverage, or null when there are no classes. */
export function weakestClass(classes: { classCode: string; covered: number; total: number }[]): { classCode: string; missed: number; total: number } | null {
  let worst: { classCode: string; missed: number; total: number; share: number } | null = null;
  for (const c of classes) {
    if (c.total <= 0) continue;
    const share = c.covered / c.total;
    if (!worst || share < worst.share) worst = { classCode: c.classCode, missed: c.total - c.covered, total: c.total, share };
  }
  return worst ? { classCode: worst.classCode, missed: worst.missed, total: worst.total } : null;
}

/** The line furthest behind its target, or null when no line has a target. */
export function laggingLine(d: DistrictDashboard): { name: string; share: number } | null {
  let worst: { name: string; share: number } | null = null;
  for (const l of d.sales.lines) {
    const share = forecastShare(l.actual, l.target, d.sales.elapsedDays, d.sales.periodDays);
    if (share !== null && (!worst || share < worst.share)) worst = { name: l.name, share };
  }
  return worst;
}

export const totalFor = (rep: AllocationRep, products: SampleProduct[]): number => products.reduce((a, p) => a + (rep.units[p.id] ?? 0), 0);
export const allocatedOf = (a: Allocation, productId: string): number => a.reps.reduce((s, r) => s + (r.units[productId] ?? 0), 0);

/** Products whose allocated units are more than the warehouse holds. */
export const overAllocated = (a: Allocation): string[] =>
  a.products.filter((p) => allocatedOf(a, p.id) > (a.batches.find((b) => b.productId === p.id)?.available ?? 0)).map((p) => p.id);

/** A units cell as a whole number of 0 or more. Returns null for anything else. */
export function parseUnits(text: string | number): number | null {
  const s = String(text).trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  return Number(s);
}

/** Only the cells that differ from what is saved, so a save sends what the manager changed. */
export function changedRows(saved: Allocation, edited: Record<string, Record<string, number>>): AllocationRow[] {
  const out: AllocationRow[] = [];
  for (const r of saved.reps) {
    for (const p of saved.products) {
      const v = edited[r.repId]?.[p.id];
      if (v !== undefined && v !== (r.units[p.id] ?? 0)) out.push({ repId: r.repId, productId: p.id, units: v });
    }
  }
  return out;
}

export function validateDecision(approve: boolean, reason: string): string | null {
  const r = reason.trim();
  if (!approve && !r) return 'district.err.reason';
  return r.length > MAX_REASON ? 'district.err.reasonLong' : null;
}

/** True when the rep has not synced for more than a day (or never). */
export const syncStale = (lastSync: string | null, now: number = Date.now()): boolean => lastSync === null || now - Date.parse(lastSync) > 864e5;

@Injectable({ providedIn: 'root' })
export class DistrictApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  dashboard(month: string): Observable<DistrictDashboard> { return this.http.get<DistrictDashboard>(`${this.base}/district/dashboard`, { params: new HttpParams().set('month', month) }); }

  jointVisits(status: string, skip: number, take: number): Observable<JointPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    return this.http.get<JointPage>(`${this.base}/joint-visits`, { params: p });
  }
  confirmJoint(id: string): Observable<JointVisit> { return this.http.post<JointVisit>(`${this.base}/joint-visits/${id}/confirm`, {}); }
  proposeJoint(id: string, at: string): Observable<JointVisit> { return this.http.post<JointVisit>(`${this.base}/joint-visits/${id}/propose`, { at }); }

  allocation(month: string): Observable<Allocation> { return this.http.get<Allocation>(`${this.base}/samples/allocations`, { params: new HttpParams().set('month', month) }); }
  saveAllocation(month: string, rows: AllocationRow[]): Observable<Allocation> { return this.http.put<Allocation>(`${this.base}/samples/allocations`, { month, rows }); }

  sampleRequests(status: string, skip: number, take: number): Observable<SampleRequestPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    return this.http.get<SampleRequestPage>(`${this.base}/samples/requests`, { params: p });
  }
  decideSampleRequest(id: string, approve: boolean, reason: string): Observable<SampleRequest> {
    return this.http.post<SampleRequest>(`${this.base}/samples/requests/${id}/decision`, { approve, reason: reason.trim() || null });
  }
  samplesReport(from: string, to: string): Observable<SamplesReport> { return this.http.get<SamplesReport>(`${this.base}/samples/report`, { params: new HttpParams().set('from', from).set('to', to) }); }

  pharmacyAreas(): Observable<PharmacyArea[]> { return this.http.get<PharmacyArea[]>(`${this.base}/pharmacies/areas`); }
  addPharmacy(p: NewPharmacy): Observable<LinkedPharmacy> { return this.http.post<LinkedPharmacy>(`${this.base}/pharmacies/linked`, p); }

  linkedPharmacies(search: string, skip: number, take: number): Observable<LinkedPharmacyPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (search.trim()) p = p.set('search', search.trim());
    return this.http.get<LinkedPharmacyPage>(`${this.base}/pharmacies/linked`, { params: p });
  }
}
