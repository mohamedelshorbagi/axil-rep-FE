import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { TeamVisit, countChanges, toDraft, Plan } from '../../../core/plans/plans.api';
import { localDay, weekOf } from '../../../core/rep/rep.api';
import { JoinVisits } from './join-visits';

const q = (el: HTMLElement, id: string) => el.querySelectorAll(`[data-testid="${id}"]`);
const visit = (over: Partial<TeamVisit>): TeamVisit => ({
  itemId: 'i1', ownerId: 'r1', ownerName: 'Rep One', day: localDay(), time: '10:00', name: 'Dr Mock', doctorId: 'd1', cancelled: false,
  visitStatus: null, participants: [], visitType: 1, ...over,
});

function open(items: TeamVisit[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(JoinVisits);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/plans/mine/overview')).flush({ weeks: [{ weekStart: localDay(), plan: null }] });
  ctrl.expectOne((r) => r.url.endsWith(`/plans/team/${localDay()}`)).flush(items);
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement };
}

describe('Join visits screen', () => {
  it('offers to join a visit that has room, and not a full or cancelled one', () => {
    const two = [{ userId: 'a', name: 'A' }, { userId: 'b', name: 'B' }];
    const { el } = open([visit({}), visit({ itemId: 'i2', participants: two, visitType: 3 }), visit({ itemId: 'i3', cancelled: true })]);
    expect(q(el, 'visit').length).toBe(2);
    expect(q(el, 'join').length).toBe(1);
  });

  it('joins, then reads the week again', () => {
    const { ctrl, f, el } = open([visit({})]);
    (q(el, 'join')[0].querySelector('button') as HTMLButtonElement).click();
    ctrl.expectOne((r) => r.url.endsWith('/plans/mine/joined/i1') && r.method === 'POST').flush({});
    ctrl.expectOne((r) => r.url.endsWith(`/plans/team/${localDay()}`)).flush([]);
    f.detectChanges();
    expect(q(el, 'empty').length).toBe(1);
  });
});

describe('cancelled visits', () => {
  it('are neither sent again nor counted as removed', () => {
    const plan = { days: [{ day: localDay(), dayType: 'field', note: null, items: [{ id: 'x', day: localDay(), time: '10:00', doctorId: 'd1', pharmacyId: null, name: 'Dr', classCode: null, outsideHours: false, outsideReason: null, cancelled: true }] }] } as unknown as Plan;
    const draft = toDraft(plan);
    expect(draft[0].items.length).toBe(0);
    expect(countChanges(plan, draft).removed).toBe(0);
    expect(weekOf([], localDay())).toBeNull();
  });
});
