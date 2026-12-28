import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Product } from '../catalog/catalog.api';
import { AppConfigService } from '../config/app-config.service';
import { Doctor } from '../doctors/doctors.api';
import { Plan, PlanContent, PlanOptions, TeamVisit } from '../plans/plans.api';
import { TargetReport, Expense, ExpensePage } from '../targets/targets.api';
import { Visit, VisitPage } from '../visits/visits.api';
import { Named } from './rep-view';

/**
 * Everything a medical rep does, from the backend's own endpoints. The server decides what is the rep's own,
 * measures the check-in distance and zone, keeps the sample bag and refuses a visit that is not complete.
 */
export const MAX_REASON = 500;
export const MAX_NOTES = 2000;
export const MAX_NEXT_ACTION = 500;
export const MAX_DETAILS = 1000;
export const MAX_REMINDER = 500;
export const REQUEST_KINDS = ['samples', 'material', 'information', 'other'] as const;

export interface RepVisit extends Visit { doctorId: string | null; pharmacyId: string | null; planItemId: string | null }
export interface SampleLine { id: string; productId: string; code: string; nameEn: string; nameAr: string; units: number }
export interface RepVisitDetail {
  visit: RepVisit;
  report: { notes: string | null; nextAction: string | null; nextVisitDate: string | null } | null;
  samples: SampleLine[];
  voiceNotes: { id: string; fileId: string; durationS: number | null; createdAt: string }[];
}
export interface CheckIn {
  clientVisitId: string; doctorId: string | null; pharmacyId: string | null; planItemId: string | null;
  latitude: number; longitude: number; accuracyM: number | null; deviceTime: string; mockLocation: boolean; reason: string | null;
}
export interface Rating { productId: string; rating: number; comment: string | null }
export interface RatingStatus { visitId: string; ratings: Rating[]; missingProductIds: string[]; complete: boolean }
export interface DoctorRequest { id: string; doctorId: string; doctorName: string; visitId: string | null; kind: string; details: string | null; status: string; response: string | null; createdAt: string }
export interface Reminder { id: string; doctorId: string | null; visitId: string | null; remindAt: string; text: string; doneAt: string | null }
export interface SampleBalance { productId: string; code: string; nameEn: string; nameAr: string; units: number }
export interface SampleMovement { id: number; productId: string; productCode: string; type: string; units: number; note: string | null; createdAt: string }
export interface ManifestItem { deckId: string; title: string; lineId: string | null; versionId: string; versionNo: number; kind: string; fileId: string; contentType: string; slideCount: number | null }
export interface UsageEvent { clientEventId: string; visitId: string; deckVersionId: string; slideNo: number; seconds: number; shownAt: string }
/** What was presented in one visit. PROPOSED shape: the backend records slide times but has no endpoint to read them per visit. */
export interface VisitPresentation { deckId: string; title: string; versionNo: number; slideCount: number | null; slides: { slideNo: number; seconds: number }[] }
export interface PlanWeek { weekStart: string; plan: Plan | null }
export interface PlanOption { code: string; name: string; totalMetres: number; outsideHours: number; content: PlanContent }
export interface GeneratedPlans { weekStart: string; distanceSource: string; options: PlanOption[]; skipped: { name: string; reason: string }[] }
export interface ExpenseInput { expenseTypeId: string; amount: number; expenseDate: string; description: string | null; receiptFileId: string; clientClaimId: string }
export interface ExpenseType { id: string; nameEn: string; nameAr: string; active: boolean }

/** The date on this device, as yyyy-mm-dd. */
export function localDay(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}

/** The week of the overview that contains the day. The server decides which weekday starts a week. */
export function weekOf(weeks: PlanWeek[], day: string): PlanWeek | null {
  return weeks.find((w) => day >= w.weekStart && day < addDays(w.weekStart, 7)) ?? null;
}

/** The server's own words when it gave some, otherwise the fallback. */
export function serverMessage(e: unknown, fallback: string): string {
  const body = e instanceof HttpErrorResponse ? (e.error as { error?: unknown } | null) : null;
  return typeof body?.error === 'string' && body.error ? body.error : fallback;
}

@Injectable({ providedIn: 'root' })
export class RepApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;
  private url(path: string): string { return `${this.base}${path}`; }

  // visits of the people below a manager, and the manager's own
  teamVisits(weekStart: string): Observable<TeamVisit[]> { return this.http.get<TeamVisit[]>(this.url(`/plans/team/${weekStart}`)); }
  joinVisit(itemId: string): Observable<unknown> { return this.http.post(this.url(`/plans/mine/joined/${itemId}`), {}); }
  leaveVisit(itemId: string): Observable<unknown> { return this.http.delete(this.url(`/plans/mine/joined/${itemId}`)); }
  markVisitDone(itemId: string): Observable<unknown> { return this.http.post(this.url(`/plans/mine/items/${itemId}/done`), {}); }
  moveVisit(itemId: string, day: string, time: string, reason: string): Observable<unknown> { return this.http.post(this.url(`/plans/mine/items/${itemId}/move`), { day, time, reason }); }
  cancelVisit(itemId: string, reason: string): Observable<unknown> { return this.http.post(this.url(`/plans/mine/items/${itemId}/cancel`), { reason }); }

  // weekly plan
  overview(): Observable<{ weeks: PlanWeek[] }> { return this.http.get<{ weeks: PlanWeek[] }>(this.url('/plans/mine/overview')); }
  planOptions(): Observable<PlanOptions> { return this.http.get<PlanOptions>(this.url('/plans/mine/options')); }
  savePlan(weekStart: string, content: PlanContent): Observable<Plan> { return this.http.put<Plan>(this.url(`/plans/mine/${weekStart}`), content); }
  submitPlan(weekStart: string): Observable<Plan> { return this.http.post<Plan>(this.url(`/plans/mine/${weekStart}/submit`), {}); }
  generatePlans(weekStart: string, perDay: number, includePharmacies: boolean): Observable<GeneratedPlans> {
    return this.http.post<GeneratedPlans>(this.url(`/plans/mine/${weekStart}/options`), { perDay, includePharmacies });
  }
  copyWeek(weekStart: string, from: string): Observable<{ plan: Plan; skipped: string[] }> {
    return this.http.post<{ plan: Plan; skipped: string[] }>(this.url(`/plans/mine/${weekStart}/copy-from/${from}`), {});
  }

  // visits
  visits(filter: { status?: string; doctorId?: string; from?: string; to?: string }, take = 50): Observable<VisitPage & { items: RepVisit[] }> {
    let p = new HttpParams().set('take', take);
    for (const [k, v] of Object.entries(filter)) if (v) p = p.set(k, v);
    return this.http.get<VisitPage & { items: RepVisit[] }>(this.url('/visits'), { params: p });
  }
  visit(id: string): Observable<RepVisitDetail> { return this.http.get<RepVisitDetail>(this.url(`/visits/${id}`)); }
  checkIn(input: CheckIn): Observable<RepVisit> { return this.http.post<RepVisit>(this.url('/visits'), input); }
  saveReport(id: string, notes: string, nextAction: string, nextVisitDate: string): Observable<unknown> {
    return this.http.put(this.url(`/visits/${id}/report`), { notes: notes.trim() || null, nextAction: nextAction.trim() || null, nextVisitDate: nextVisitDate || null });
  }
  addSamples(id: string, items: { productId: string; units: number }[]): Observable<unknown> { return this.http.post(this.url(`/visits/${id}/samples`), { items }); }
  addVoiceNote(id: string, fileId: string, durationS: number): Observable<unknown> {
    return this.http.post(this.url(`/visits/${id}/voice-notes`), { fileId, durationS, clientNoteId: crypto.randomUUID() });
  }
  complete(id: string, signatureFileId: string | null): Observable<unknown> { return this.http.post(this.url(`/visits/${id}/complete`), { signatureFileId }); }
  ratings(visitId: string): Observable<RatingStatus> { return this.http.get<RatingStatus>(this.url(`/visits/${visitId}/ratings`)); }
  saveRatings(visitId: string, items: Rating[]): Observable<RatingStatus> { return this.http.put<RatingStatus>(this.url(`/visits/${visitId}/ratings`), { items }); }

  // doctors
  doctor(id: string): Observable<Doctor> { return this.http.get<Doctor>(this.url(`/doctors/${id}`)); }
  requests(status = ''): Observable<{ items: DoctorRequest[]; total: number }> {
    let p = new HttpParams().set('take', 100);
    if (status) p = p.set('status', status);
    return this.http.get<{ items: DoctorRequest[]; total: number }>(this.url('/doctor-requests'), { params: p });
  }
  raiseRequest(doctorId: string, visitId: string | null, kind: string, details: string): Observable<DoctorRequest> {
    return this.http.post<DoctorRequest>(this.url('/doctor-requests'), { doctorId, visitId, kind, details: details.trim() || null, clientRequestId: crypto.randomUUID() });
  }

  /** Names for the ids a doctor carries. */
  names(list: 'specialties' | 'classes'): Observable<Named[]> { return this.http.get<Named[]>(this.url(`/master/${list}`)); }

  // reminders
  reminders(): Observable<Reminder[]> { return this.http.get<Reminder[]>(this.url('/reminders')); }
  addReminder(text: string, remindAt: string, doctorId: string | null, visitId: string | null): Observable<Reminder> {
    return this.http.post<Reminder>(this.url('/reminders'), { text: text.trim(), remindAt, doctorId, visitId, clientReminderId: crypto.randomUUID() });
  }
  reminderDone(id: string): Observable<unknown> { return this.http.post(this.url(`/reminders/${id}/done`), {}); }

  // samples
  samples(): Observable<SampleBalance[]> { return this.http.get<SampleBalance[]>(this.url('/samples')); }
  sampleMovements(): Observable<{ items: SampleMovement[]; total: number }> {
    return this.http.get<{ items: SampleMovement[]; total: number }>(this.url('/samples/movements'), { params: new HttpParams().set('take', 30) });
  }
  returnSamples(productId: string, units: number, note: string): Observable<SampleBalance[]> {
    return this.http.post<SampleBalance[]>(this.url('/samples/returns'), { productId, units, note: note.trim() || null });
  }

  // presentations
  manifest(): Observable<ManifestItem[]> { return this.http.get<ManifestItem[]>(this.url('/decks/manifest')); }
  visitPresentations(visitId: string): Observable<VisitPresentation[]> { return this.http.get<VisitPresentation[]>(this.url(`/visits/${visitId}/presentations`)); }
  uploadUsage(events: UsageEvent[]): Observable<unknown> { return this.http.post(this.url('/decks/usage'), { events }); }

  // products (read only)
  products(search = ''): Observable<{ items: Product[]; total: number }> {
    let p = new HttpParams().set('take', 100);
    if (search.trim()) p = p.set('search', search.trim());
    return this.http.get<{ items: Product[]; total: number }>(this.url('/catalog/products'), { params: p });
  }

  targets(from: string, to: string): Observable<TargetReport> { return this.http.get<TargetReport>(this.url('/targets'), { params: new HttpParams().set('from', from).set('to', to) }); }

  // expenses
  expenses(): Observable<ExpensePage> { return this.http.get<ExpensePage>(this.url('/expenses'), { params: new HttpParams().set('take', 50) }); }
  expenseTypes(): Observable<ExpenseType[]> { return this.http.get<ExpenseType[]>(this.url('/master/expense-types')); }
  submitExpense(input: ExpenseInput): Observable<Expense> { return this.http.post<Expense>(this.url('/expenses'), input); }
}
