import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { switchesChanged } from '../../../core/orders/pharmacy-sms.api';
import { PharmacySmsCard } from './pharmacy-sms-card';

@Component({ imports: [PharmacySmsCard], template: '<app-pharmacy-sms-card [pharmacyId]="id" />' })
class Host { id = 'ph1'; }

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('pharmacy SMS switches', () => {
  it('tells when the switches differ', () => {
    const a = { specialDiscount: true, offers: true, points: true };
    expect(switchesChanged(a, { ...a })).toBe(false);
    expect(switchesChanged(a, { ...a, offers: false })).toBe(true);
  });

  function open() {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/pharmacies/ph1/sms-switches')).flush({ specialDiscount: true, offers: true, points: false });
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement };
  }

  it('shows the three switches with Save disabled until one changes, then saves them', () => {
    const { ctrl, f, el } = open();
    expect(el.querySelectorAll('p-checkbox').length).toBe(3);
    expect(q(el, 'sms-always')).not.toBeNull();
    const save = () => q(el, 'sms-save')!.querySelector('button') as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    const card = f.debugElement.children[0].componentInstance as { set(k: string, on: boolean): void };
    card.set('points', true);
    f.detectChanges();
    expect(save().disabled).toBe(false);
    save().click();
    const put = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/pharmacies/ph1/sms-switches'));
    expect(put.request.body).toEqual({ specialDiscount: true, offers: true, points: true });
    put.flush({ specialDiscount: true, offers: true, points: true });
    f.detectChanges();
    expect(q(el, 'sms-saved')).not.toBeNull();
    expect(save().disabled).toBe(true);
  });

  it('shows an error when saving fails', () => {
    const { ctrl, f, el } = open();
    (f.debugElement.children[0].componentInstance as { set(k: string, on: boolean): void }).set('offers', false);
    f.detectChanges();
    (q(el, 'sms-save')!.querySelector('button') as HTMLButtonElement).click();
    ctrl.expectOne((r) => r.method === 'PUT').flush({ error: 'x' }, { status: 400, statusText: 'Bad' });
    f.detectChanges();
    expect(q(el, 'sms-error')).not.toBeNull();
  });
});
