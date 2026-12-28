import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Frequency } from './frequency';

const q = (el: HTMLElement, id: string) => el.querySelectorAll(`[data-testid="${id}"]`);

function open(doctors: unknown[]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Frequency);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/core-rate/employees')).flush([]);
  ctrl.expectOne((r) => r.url.endsWith('/frequency') && !!r.params.get('month')).flush({ month: '2026-12', doctors });
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('Doctor Frequency screen', () => {
  it('lists each doctor with the visit count and who went', () => {
    const el = open([{ doctorId: 'd1', name: 'Dr Mock', visits: 1, single: 0, double: 0, triple: 1, byEmployee: [{ userId: 'u1', name: 'Rep', visits: 1 }] }]);
    expect(q(el, 'doctor').length).toBe(1);
    expect(q(el, 'visits')[0].textContent?.trim()).toBe('1');
  });

  it('says so when the month has no visits', () => {
    expect(q(open([]), 'empty').length).toBe(1);
  });
});
