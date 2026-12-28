import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { CoreRateRow } from '../../../core/core-rate/core-rate.api';
import { CoreRate } from './core-rate';

const q = (el: HTMLElement, id: string) => el.querySelectorAll(`[data-testid="${id}"]`);
const row = (over: Partial<CoreRateRow> = {}): CoreRateRow => ({
  userId: 'u1', name: 'Rep', role: 'medical_rep', actual: 2, target: 0, workingDays: 0, averagePerWorkingDay: null, achievement: null, canSetTarget: false, ...over,
});

function open(rows: CoreRateRow[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(CoreRate);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/core-rate/employees')).flush([]);
  ctrl.expectOne((r) => r.url.endsWith('/core-rate') && r.params.get('period') === 'day').flush({ period: 'day', from: '2026-12-06', to: '2026-12-06', rows });
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement };
}

describe('Core Rate screen', () => {
  it('shows a dash when the target is zero', () => {
    const { el } = open([row()]);
    expect(q(el, 'achievement')[0].textContent?.trim()).toBe('—');
  });

  it('offers target setting only where the server allows it', () => {
    const { el } = open([row(), row({ userId: 'u2', canSetTarget: true, target: 4, achievement: 50 })]);
    expect(q(el, 'set-target').length).toBe(1);
    expect(q(el, 'achievement')[1].textContent?.trim()).toBe('50%');
  });

  it('asks again when the period changes', () => {
    const { ctrl, el } = open([row()]);
    (q(el, 'period-month')[0] as HTMLButtonElement).click();
    ctrl.expectOne((r) => r.url.endsWith('/core-rate') && r.params.get('period') === 'month');
  });
});
