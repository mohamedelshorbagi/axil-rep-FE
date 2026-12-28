import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { MENU, visibleMenu } from '../../core/layout/menu';
import { GeoService } from '../../core/rep/geo.service';
import { localDay, weekOf } from '../../core/rep/rep.api';
import { RepCheckIn } from './check-in/check-in';
import { DeckPlayer } from './deck-player/deck-player';
import { RepExpenses } from './my-expenses/my-expenses';
import { RepPlan, draftWeek } from './my-plan/my-plan';
import { RepSamples } from './samples-bag/samples-bag';
import { RepToday } from './today/today';
import { RepVisitScreen } from './visit/visit';

const position = { latitude: 30.001, longitude: 31.001, accuracyM: 10 };

function open<T>(component: Type<T>, params: { query?: Record<string, string>; path?: Record<string, string> } = {}, inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
      { provide: GeoService, useValue: { current: () => Promise.resolve(position) } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params.query ?? {}), paramMap: convertToParamMap(params.path ?? {}) } } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(component);
  for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
  f.detectChanges();
  const all = (id: string): HTMLElement[] => [...f.nativeElement.querySelectorAll(`[data-testid="${id}"]`)];
  const press = (id: string, i = 0) => { (all(id)[i].querySelector('button') ?? all(id)[i]).click(); f.detectChanges(); };
  const one = (url: string, method = 'GET') => http.expectOne((r) => r.url === url && r.method === method);
  return { http, f, all, press, one };
}

const planned = { id: 'i1', day: localDay(), time: '10:30', doctorId: 'd1', pharmacyId: null, name: 'Dr One', classCode: 'A', outsideHours: false, outsideReason: null };
const plan = (status: string) => ({ id: 'p', status, rejectReason: null, days: [{ day: localDay(), dayType: 'field', note: null, items: [planned] }] });
const visit = (over: object = {}) => ({
  id: 'v1', doctorId: 'd1', doctorName: 'Dr One', pharmacyId: null, pharmacyName: null, planItemId: null, status: 'checked_in', distanceM: 20, withinZone: true,
  reason: null, createdAt: '2026-12-07T10:00:00Z', ...over,
});

describe('Rep menu', () => {
  it('gives a medical rep their own screens instead of the managers doctor list', () => {
    const perms = ['field.rep', 'doctors.view', 'plans.edit', 'expenses.submit'];
    const routes = visibleMenu(MENU, (p) => perms.includes(p), () => true, (r) => r === 'medical_rep').map((m) => m.route);
    expect(routes).toEqual(expect.arrayContaining(['/rep/today', '/rep/plan', '/rep/doctors', '/rep/samples', '/rep/expenses', '/rep/products']));
    expect(routes).not.toContain('/doctors');
    expect(routes).toContain('/dashboard');
    expect(routes).toContain('/rep/visits');
    expect(new Set(routes).size).toBe(routes.length);
  });
});

describe('Today', () => {
  it('lists the planned visits of today with a check-in for the ones not made', () => {
    const { one, f, all } = open(RepToday);
    one('/api/plans/mine/overview').flush({ weeks: [{ weekStart: localDay(), plan: plan('approved') }] });
    const [today, openOnes] = TestBed.inject(HttpTestingController).match((r) => r.url === '/api/visits');
    today.flush({ items: [], total: 0 });
    openOnes.flush({ items: [visit()], total: 1 });
    one('/api/reminders').flush([]);
    f.detectChanges();
    expect(all('planned').length).toBe(1);
    expect(all('check-in').length).toBe(1);
    expect(all('open-visit').length).toBe(1);
  });

  it('picks the week that contains the day', () => {
    const weeks = [{ weekStart: '2026-12-06', plan: null }, { weekStart: '2026-12-13', plan: null }];
    expect(weekOf(weeks, '2026-12-12')?.weekStart).toBe('2026-12-06');
    expect(weekOf(weeks, '2026-12-13')?.weekStart).toBe('2026-12-13');
    expect(weekOf(weeks, '2026-12-05')).toBeNull();
  });
});

describe('Check-in', () => {
  it('asks for a reason when the server says it is outside the zone, and keeps the same visit id', async () => {
    const { one, f, all, press } = open(RepCheckIn, { query: { doctorId: 'd1', name: 'Dr One', planItemId: 'i1' } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await f.whenStable();
    f.detectChanges();
    press('send');
    const first = one('/api/visits', 'POST');
    expect(first.request.body).toMatchObject({ doctorId: 'd1', pharmacyId: null, planItemId: 'i1', latitude: 30.001, reason: null });
    first.flush({ error: 'You are 500 m away (the zone is 200 m). Write a reason to check in.' }, { status: 400, statusText: 'Bad Request' });
    f.detectChanges();
    expect(all('refused')[0].textContent).toContain('500 m');
    f.componentInstance['reason'] = 'The clinic moved';
    f.componentInstance.send();
    const second = one('/api/visits', 'POST');
    expect(second.request.body.reason).toBe('The clinic moved');
    expect(second.request.body.clientVisitId).toBe(first.request.body.clientVisitId);
    second.flush(visit());
    expect(navigate).toHaveBeenCalledWith(['/rep/visits', 'v1']);
  });
});

describe('Visit', () => {
  const sample = { id: 's1', productId: 'p1', code: 'C1', nameEn: 'Product', nameAr: 'منتج', units: 2 };

  function start(samples: object[]) {
    const t = open(RepVisitScreen, { path: { id: 'v1' } });
    t.one('/api/visits/v1').flush({ visit: visit(), report: null, samples, voiceNotes: [] });
    t.one('/api/catalog/products').flush({ items: [], total: 0 });
    t.one('/api/decks/manifest').flush([]);
    t.one('/api/samples').flush([{ productId: 'p1', code: 'C1', nameEn: 'Product', nameAr: 'منتج', units: 3 }]);
    if (samples.length) t.one('/api/visits/v1/ratings').flush({ visitId: 'v1', ratings: [], missingProductIds: ['p1'], complete: false });
    t.one('/api/doctor-requests').flush({ items: [], total: 0 });
    t.f.detectChanges();
    return t;
  }

  it('never hands over more units than the bag holds, and wants them recorded before finishing', () => {
    const { f, all, press, one } = start([]);
    for (let i = 0; i < 5; i++) press('more');
    expect(all('units')[0].textContent?.trim()).toBe('3');
    expect(all('blocker')[0].textContent).toContain('rep.visit.unrecorded');
    press('record-samples');
    expect(one('/api/visits/v1/samples', 'POST').request.body).toEqual({ items: [{ productId: 'p1', units: 3 }] });
    f.detectChanges();
  });

  it('finishes only with a rating for each sample product and a signature', () => {
    const { f, all, press, one } = start([sample]);
    expect(all('blocker')[0].textContent).toContain('rep.visit.rateAll');
    press('star', 3);
    const rating = one('/api/visits/v1/ratings', 'PUT');
    expect(rating.request.body).toEqual({ items: [{ productId: 'p1', rating: 4, comment: null }] });
    rating.flush({ visitId: 'v1', ratings: [], missingProductIds: [], complete: true });
    f.detectChanges();
    expect(all('blocker')[0].textContent).toContain('rep.visit.needSignature');

    f.componentInstance['signature'].set(new File(['x'], 'signature.png', { type: 'image/png' }));
    f.componentInstance.finish();
    const upload = one('/api/files', 'POST');
    expect((upload.request.body as FormData).get('kind')).toBe('visit_signature');
    upload.flush({ id: 'sig' });
    expect(one('/api/visits/v1/complete', 'POST').request.body).toEqual({ signatureFileId: 'sig' });
  });

  it('shows a completed visit as a summary only', () => {
    const t = open(RepVisitScreen, { path: { id: 'v1' } });
    t.one('/api/visits/v1').flush({ visit: visit({ status: 'completed' }), report: { notes: 'Fine', nextAction: null, nextVisitDate: null }, samples: [sample], voiceNotes: [] });
    t.f.detectChanges();
    t.one('/api/visits/v1/presentations').flush([{ deckId: 'd', title: 'Launch', versionNo: 1, slideCount: 4, slides: [{ slideNo: 1, seconds: 38 }, { slideNo: 3, seconds: 71 }, { slideNo: 3, seconds: 5 }] }]);
    t.f.detectChanges();
    expect(t.all('summary').length).toBe(1);
    expect(t.all('notes')[0].textContent).toContain('Fine');
    expect(t.all('slide').map((s) => s.querySelector('bdi')!.textContent)).toEqual(['38 s', '0 s', '76 s', '0 s']);
    expect(t.all('total')[0].textContent).toContain('114 s');
    expect(t.all('finish').length).toBe(0);
    t.http.expectNone('/api/samples');
  });

  it('says so when the server cannot give the slide times', () => {
    const t = open(RepVisitScreen, { path: { id: 'v1' } });
    t.one('/api/visits/v1').flush({ visit: visit({ status: 'completed' }), report: null, samples: [], voiceNotes: [] });
    t.f.detectChanges();
    t.one('/api/visits/v1/presentations').flush(null, { status: 404, statusText: 'Not Found' });
    t.f.detectChanges();
    expect(t.all('no-presentation')[0].textContent).toContain('rep.detail.unavailable');
  });
});

describe('Presentation player', () => {
  const deck = { deckId: 'd', title: 'Deck', lineId: null, versionId: 'ver', versionNo: 1, kind: 'pdf', fileId: 'f1', contentType: 'application/pdf', slideCount: 3 };

  function play(visitId: string | null) {
    URL.createObjectURL = vi.fn(() => 'blob:deck');
    URL.revokeObjectURL = vi.fn();
    vi.useFakeTimers();
    const t = open(DeckPlayer, {}, { deck, visitId });
    t.one('/api/files/f1/content').flush(new Blob(['x']));
    t.f.detectChanges();
    vi.advanceTimersByTime(4000);
    t.press('next');
    vi.advanceTimersByTime(2000);
    t.press('close-player');
    vi.useRealTimers();
    return t;
  }

  it('sends the seconds of each slide of a visit when closed', () => {
    const { one } = play('v1');
    const events = one('/api/decks/usage', 'POST').request.body.events;
    expect(events.map((e: { slideNo: number; seconds: number }) => [e.slideNo, e.seconds])).toEqual([[1, 4], [2, 2]]);
  });

  it('records nothing outside a visit', () => {
    play(null).http.expectNone('/api/decks/usage');
  });
});

describe('My weekly plan', () => {
  const options = {
    dayTypes: [{ code: 'field', nameEn: 'Field', nameAr: 'ميداني', allowsVisits: true }],
    pharmacies: [],
    doctors: [{ id: 'd1', name: 'Dr One', classCode: 'A', visitDays: null, visitFrom: null, visitTo: null }],
  };
  const start = (status: string | null, given: object = options) => {
    const t = open(RepPlan);
    t.one('/api/plans/mine/options').flush(given);
    t.one('/api/plans/mine/overview').flush({ weeks: [{ weekStart: localDay(), plan: status ? plan(status) : null }] });
    t.f.detectChanges();
    return t;
  };

  it('fills seven days', () => {
    expect(draftWeek({ weekStart: '2026-12-06', plan: null }).map((d) => d.day).at(-1)).toBe('2026-12-12');
  });

  it('saves what is on the screen before sending it', () => {
    const { press, one } = start('draft');
    press('submit');
    const save = one(`/api/plans/mine/${localDay()}`, 'PUT');
    expect(save.request.body.days.length).toBe(7);
    expect(save.request.body.days[0].items).toEqual([{ time: '10:30', doctorId: 'd1', pharmacyId: null, outsideReason: null }]);
    save.flush(plan('draft'));
    one(`/api/plans/mine/${localDay()}/submit`, 'POST').flush(plan('submitted'));
  });

  it('offers three ways to start an empty week', () => {
    const { all, press } = start(null);
    expect(all('scratch').length).toBe(1);
    expect(all('day').length).toBe(0);
    press('scratch');
    expect(all('day').length).toBe(7);
    expect(all('save').length).toBe(1);
  });

  it('goes back to the placeholder after adding a visit, so the same one can be picked again', () => {
    const { f, all, press } = start(null);
    press('scratch');
    const pick = all('add')[0] as HTMLSelectElement;
    for (let n = 0; n < 2; n++) {
      pick.value = 'd:d1';
      pick.dispatchEvent(new Event('change'));
      f.detectChanges();
      expect(pick.value).toBe('');
    }
    expect(all('item').length).toBe(2);
  });

  it('says so when no doctors or pharmacies are assigned', () => {
    expect(start(null).all('nobody').length).toBe(0);
    TestBed.resetTestingModule();
    expect(start(null, { ...options, doctors: [] }).all('nobody').length).toBe(1);
  });

  it('is read only once sent or approved', () => {
    for (const status of ['submitted', 'approved']) {
      TestBed.resetTestingModule();
      const { all } = start(status);
      expect(all('submit').length).toBe(0);
      expect(all('remove').length).toBe(0);
    }
  });
});

describe('Sample bag', () => {
  it('returns no more than is held', () => {
    const { f, one } = open(RepSamples);
    one('/api/samples').flush([{ productId: 'p1', code: 'C1', nameEn: 'Product', nameAr: 'منتج', units: 3 }]);
    one('/api/samples/movements').flush({ items: [], total: 0 });
    f.componentInstance['productId'] = 'p1';
    f.componentInstance['units'] = 4;
    f.componentInstance.giveBack();
    f.componentInstance['units'] = 2;
    f.componentInstance.giveBack();
    expect(one('/api/samples/returns', 'POST').request.body).toEqual({ productId: 'p1', units: 2, note: null });
  });
});

describe('My expenses', () => {
  it('needs a receipt, then uploads it and sends the claim', () => {
    const { f, one, http, all } = open(RepExpenses);
    one('/api/master/expense-types').flush([{ id: 'e1', nameEn: 'Travel', nameAr: 'انتقال', active: true }]);
    one('/api/expenses').flush({ items: [], total: 0, totalAmount: 0 });
    f.componentInstance['typeId'] = 'e1';
    f.componentInstance['amount'] = 50;
    f.componentInstance.send();
    f.detectChanges();
    expect(all('notice')[0].textContent).toContain('rep.expenses.err.receipt');
    http.expectNone('/api/files');
    f.componentInstance.pick({ target: { files: [new File(['x'], 'r.png', { type: 'image/png' })] } } as unknown as Event);
    f.componentInstance.send();
    one('/api/files', 'POST').flush({ id: 'file-1' });
    expect(one('/api/expenses', 'POST').request.body).toMatchObject({ expenseTypeId: 'e1', amount: 50, receiptFileId: 'file-1' });
  });
});
