import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import en from '../../../../../public/i18n/en.json';
import { I18nService } from '../../../core/i18n/i18n.service';
import { SamplesReport } from '../../../core/district/district.api';
import { SamplesReportPage } from './report';

const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const report = (): SamplesReport => ({
  from: '2026-12-01', to: '2026-12-10',
  byProduct: [{ productId: 'p1', name: 'Mock Product 1', units: 300 }, { productId: 'p2', name: 'Mock Product 2', units: 612 }],
  byRep: [{ repId: 'r1', repName: 'Rep One', units: 500, doctors: 24, signedPct: 100 }, { repId: 'r2', repName: 'Rep Two', units: 412, doctors: 20, signedPct: 95 }],
});

type Cmp = { from: string; to: string; load(): void };

function open() {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), { provide: I18nService, useValue: { lang: signal('en'), t: (k: string) => (en as Record<string, string>)[k] ?? k } }] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(SamplesReportPage);
  f.detectChanges();
  const first = ctrl.expectOne((r) => r.url.endsWith('/samples/report'));
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as Cmp, first };
}

describe('Samples report screen', () => {
  it('asks for this month so far and shows the units by product and by rep', () => {
    const { f, el, first } = open();
    expect(first.request.params.get('from')).toMatch(/^\d{4}-\d{2}-01$/);
    expect(first.request.params.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    first.flush(report());
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="product"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="rep"]').length).toBe(2);
    expect(q(el, 'headline')?.textContent).toContain('Mock Product 2');
      });

  it('scales the bars to the biggest product', () => {
    const { f, el, first } = open();
    first.flush(report());
    f.detectChanges();
    const widths = [...el.querySelectorAll('[data-testid="product"] .track i')].map((i) => (i as HTMLElement).style.width);
    expect(widths).toEqual([`${(300 / 612) * 100}%`, '100%']);
  });

  it('does not ask when the start is after the end', () => {
    const { ctrl, f, el, cmp, first } = open();
    first.flush(report());
    cmp.from = '2026-12-20'; cmp.to = '2026-12-10';
    cmp.load(); f.detectChanges();
    ctrl.expectNone((r) => r.url.endsWith('/samples/report'));
    expect(q(el, 'range-error')).not.toBeNull();
  });

  it('says so when the report cannot be loaded', () => {
    const { f, el, first } = open();
    first.flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });
    f.detectChanges();
    expect(q(el, 'load-error')).not.toBeNull();
  });

  it('downloads the report for Excel', () => {
    const { f, first } = open();
    first.flush(report());
    f.detectChanges();
    const names: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    (f.componentInstance as unknown as { exportXls(): void }).exportXls();
    expect(names).toEqual(['samples-2026-12-01-2026-12-10.csv']);
  });
});
