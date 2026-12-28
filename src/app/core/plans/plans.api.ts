import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/** The server's default minimum for a written reason (company setting validation.rejection_reason_min_chars). The server stays the judge. */
export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const PLAN_STATUSES = ['submitted', 'approved', 'rejected', 'draft'] as const;

export interface Participant { userId: string; name: string }
export interface PlanItem {
  id: string; day: string; time: string; doctorId: string | null; pharmacyId: string | null; name: string; classCode: string | null; outsideHours: boolean; outsideReason: string | null;
  participants?: Participant[]; visitType?: number; done?: boolean; cancelled?: boolean; cancelReason?: string | null; changeReason?: string | null;
}
/** A visit of somebody below the manager, with the people on it. visitType is how many go: 1 single, 2 double, 3 triple. */
export interface TeamVisit {
  itemId: string; ownerId: string; ownerName: string; day: string; time: string; name: string; doctorId: string | null; cancelled: boolean;
  visitStatus: string | null; participants: Participant[]; visitType: number;
}
export interface PlanDay { day: string; dayType: string; note: string | null; items: PlanItem[] }
export interface PlanEvent { id: string; event: string; actorId: string | null; actorName: string | null; reason: string | null; details: string | null; at: string }
export interface PlanStats { visits: number; doctors: number; pharmacyVisits: number; outsideHours: number; classATotal: number; classACovered: number }
export interface Plan {
  id: string; repId: string; repName: string; weekStart: string; status: string; submittedAt: string | null; decidedBy: string | null; decidedAt: string | null;
  rejectReason: string | null; days: PlanDay[]; stats: PlanStats; events: PlanEvent[];
}
export interface PlanSummary { id: string; repId: string; repName: string; weekStart: string; status: string; submittedAt: string | null; visits: number; outsideHours: number }
export interface PlanPage { items: PlanSummary[]; total: number }
export interface PlanDoctor { id: string; name: string; classCode: string | null; visitDays: number[] | null; visitFrom: string | null; visitTo: string | null }
export interface PlanPharmacy { id: string; systemCode: string; name: string }
export interface DayType { code: string; nameEn: string; nameAr: string; allowsVisits: boolean }
export interface PlanOptions { doctors: PlanDoctor[]; pharmacies: PlanPharmacy[]; dayTypes: DayType[] }

/** What the manager edits: a copy of the plan's days with plain fields. */
export interface DraftItem { key: string; time: string; doctorId: string | null; pharmacyId: string | null; name: string; classCode: string | null; reason: string }
export interface DraftDay { day: string; dayType: string; note: string | null; items: DraftItem[] }
export interface PlanContent { days: { day: string; dayType: string; note: string | null; items: { time: string; doctorId: string | null; pharmacyId: string | null; outsideReason: string | null }[] }[] }

/** ISO weekday (1 Monday .. 7 Sunday) of a "YYYY-MM-DD" date, without time zone surprises. */
export function isoDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

/** Same rule as the server: outside the doctor's allowed weekdays, or outside the visit window (the edges count as inside). */
export function isOutside(d: PlanDoctor | undefined, day: string, time: string): boolean {
  if (!d) return false;
  if (d.visitDays && d.visitDays.length > 0 && !d.visitDays.includes(isoDay(day))) return true;
  return !!(d.visitFrom && d.visitTo && (time < d.visitFrom || time > d.visitTo));
}

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function toDraft(p: Plan): DraftDay[] {
  return p.days.map((d) => ({
    day: d.day, dayType: d.dayType, note: d.note,
    // a cancelled visit stays on the server as a record; it is not part of what gets saved again
    items: d.items.filter((i) => !i.cancelled).map((i) => ({ key: i.id, time: i.time, doctorId: i.doctorId, pharmacyId: i.pharmacyId, name: i.name, classCode: i.classCode, reason: i.outsideReason ?? '' })),
  }));
}

export function toContent(days: DraftDay[]): PlanContent {
  return {
    days: days.map((d) => ({
      day: d.day, dayType: d.dayType, note: d.note,
      items: d.items.map((i) => ({ time: i.time, doctorId: i.doctorId, pharmacyId: i.pharmacyId, outsideReason: i.reason.trim() || null })),
    })),
  };
}

export interface ChangeCount { added: number; removed: number; moved: number; dayTypes: number }
export const totalChanges = (c: ChangeCount): number => c.added + c.removed + c.moved + c.dayTypes;

/** What the manager changed compared with the plan as sent: visits added, removed, moved to another time, and day types switched. */
export function countChanges(before: Plan, after: DraftDay[]): ChangeCount {
  const key = (i: { doctorId: string | null; pharmacyId: string | null }) => (i.doctorId ? 'd' + i.doctorId : 'p' + i.pharmacyId);
  const was = new Map(before.days.flatMap((d) => d.items.filter((i) => !i.cancelled).map((i) => [`${key(i)}|${d.day}`, i.time] as const)));
  const now = new Map(after.flatMap((d) => d.items.map((i) => [`${key(i)}|${d.day}`, i.time] as const)));
  const types = new Map(before.days.map((d) => [d.day, d.dayType]));
  return {
    added: [...now.keys()].filter((k) => !was.has(k)).length,
    removed: [...was.keys()].filter((k) => !now.has(k)).length,
    moved: [...now].filter(([k, t]) => was.has(k) && was.get(k) !== t).length,
    dayTypes: after.filter((d) => (types.get(d.day) ?? 'field') !== d.dayType).length + before.days.filter((d) => !after.some((a) => a.day === d.day) && d.dayType !== 'field').length,
  };
}

/** Null when the manager's edited plan can be sent. Keys are i18n keys. */
export function validateDraft(days: DraftDay[], options: PlanOptions | null): string | null {
  for (const d of days) {
    for (const i of d.items) {
      if (!TIME.test(i.time)) return 'plans.err.time';
      const doc = options?.doctors.find((x) => x.id === i.doctorId);
      if (isOutside(doc, d.day, i.time) && !i.reason.trim()) return 'plans.err.outsideReason';
      if (i.reason.trim().length > REASON_MAX) return 'plans.err.reasonLong';
    }
  }
  return null;
}

export function validateReject(reason: string): string | null {
  const r = reason.trim();
  if (r.length < REASON_MIN) return 'plans.err.reasonShort';
  if (r.length > REASON_MAX) return 'plans.err.reasonLong';
  return null;
}

@Injectable({ providedIn: 'root' })
export class PlansApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  list(status: string, repId: string, weekStart: string, skip: number, take: number): Observable<PlanPage> {
    let p = new HttpParams().set('skip', skip).set('take', take);
    if (status) p = p.set('status', status);
    if (repId) p = p.set('repId', repId);
    if (weekStart) p = p.set('weekStart', weekStart);
    return this.http.get<PlanPage>(`${this.base}/plans`, { params: p });
  }
  /** Every plan of the manager's reps for one week, whatever its status (up to 200). */
  week(weekStart: string): Observable<PlanPage> { return this.list('', '', weekStart, 0, 200); }
  get(id: string): Observable<Plan> { return this.http.get<Plan>(`${this.base}/plans/${id}`); }
  options(id: string): Observable<PlanOptions> { return this.http.get<PlanOptions>(`${this.base}/plans/${id}/options`); }
  approve(id: string, changes: PlanContent | null): Observable<Plan> { return this.http.post<Plan>(`${this.base}/plans/${id}/approve`, changes ? { changes } : {}); }
  reject(id: string, reason: string): Observable<Plan> { return this.http.post<Plan>(`${this.base}/plans/${id}/reject`, { reason: reason.trim() }); }
}

/** The Sunday that starts the week of this date (yyyy-mm-dd; weeks start on Sunday). */
export function weekStartOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** The three weeks the manager sees at once: the week of the date and the two after it. */
export function threeWeeks(date: string): string[] {
  const first = new Date(`${weekStartOf(date)}T00:00:00Z`);
  return [0, 7, 14].map((n) => { const d = new Date(first); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); });
}

export interface CalendarRow { repId: string; repName: string; cells: (PlanSummary | null)[] }

/** One row per rep with a cell for each week; a rep with no plan in a week has an empty cell. Rows are in name order. */
export function calendarRows(weeks: string[], plans: PlanSummary[]): CalendarRow[] {
  const reps = new Map<string, string>();
  for (const p of plans) reps.set(p.repId, p.repName);
  return [...reps.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([repId, repName]) => ({ repId, repName, cells: weeks.map((w) => plans.find((p) => p.repId === repId && p.weekStart === w) ?? null) }));
}
