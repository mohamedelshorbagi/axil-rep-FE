import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '../i18n/i18n.service';
import { PrintPageService } from './print-page.service';

describe('PrintPageService', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { svc: TestBed.inject(PrintPageService), ctrl: TestBed.inject(HttpTestingController), i18n: TestBed.inject(I18nService) };
  }

  it('names the server page for each document', () => {
    const { svc } = setup();
    expect(svc.paths.order('a')).toBe('/orders/a/print');
    expect(svc.paths.deskOrder('a')).toBe('/desk/orders/a/print');
    expect(svc.paths.pickingSlip('a')).toBe('/fulfilment/orders/a/print');
  });

  it('asks for the page in the language the user sees and returns it as html', async () => {
    const { svc, ctrl, i18n } = setup();
    i18n.lang.set('ar');
    let blob: Blob | undefined;
    svc.fetch('/orders/a/print').subscribe((b) => (blob = b));
    const req = ctrl.expectOne((r) => r.url.endsWith('/orders/a/print?lang=ar'));
    expect(req.request.responseType).toBe('text');
    req.flush('<html dir="rtl"></html>');
    expect(blob?.type).toContain('text/html');
    const text = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob!); });
    expect(text).toContain('dir="rtl"');
  });

  it('opens the tab first and closes it when the page cannot be fetched', () => {
    const { svc, ctrl } = setup();
    const tab = { close: vi.fn(), location: { href: '' } } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    svc.open('/orders/a/print').subscribe({ error: () => undefined });
    expect(open).toHaveBeenCalledWith('', '_blank');
    ctrl.expectOne((r) => r.url.includes('/orders/a/print')).flush('no', { status: 500, statusText: 'x' });
    expect(tab.close).toHaveBeenCalled();
    open.mockRestore();
  });
});
