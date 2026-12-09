import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../../core/config/app-config.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { PushPlatform, fromBase64Url } from '../../../core/notifications/push-platform';
import { PushCard } from './push-card';

const json = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'k', auth: 'a' } };
const tick = () => new Promise((r) => setTimeout(r));

function setup(over: Partial<Record<'supported' | 'permission' | 'granted' | 'current', unknown>> = {}) {
  const subscription = { toJSON: () => json, unsubscribe: vi.fn().mockResolvedValue(true) } as unknown as PushSubscription;
  const platform = {
    supported: () => over.supported ?? true,
    permission: () => over.permission ?? 'default',
    requestPermission: vi.fn().mockResolvedValue(over.granted ?? 'granted'),
    current: vi.fn().mockResolvedValue(over.current ? subscription : null),
    subscribe: vi.fn().mockResolvedValue(subscription),
  };
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
      { provide: PushPlatform, useValue: platform },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(PushCard);
  f.detectChanges();
  const el = (id: string) => f.nativeElement.querySelector(`[data-testid="${id}"]`);
  const settle = async () => { await tick(); f.detectChanges(); };
  const key = async () => { http.expectOne('/api/devices/web-push/public-key').flush({ publicKey: 'AQID' }); await settle(); };
  return { http, f, el, platform, subscription, settle, key };
}

describe('PushCard', () => {
  it('stays hidden when the browser cannot push, without calling the server', async () => {
    const { http, el, settle } = setup({ supported: false });
    await settle();
    http.expectNone('/api/devices/web-push/public-key');
    expect(el('push-card')).toBeNull();
  });

  it('stays hidden when the company has not switched web push on', async () => {
    const { http, el, settle } = setup();
    http.expectOne('/api/devices/web-push/public-key').flush({}, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el('push-card')).toBeNull();
    expect(el('push-error')).toBeNull();
  });

  it('asks for permission only on the button, then registers this browser', async () => {
    const { http, f, el, platform, settle, key } = setup();
    await key();
    expect(platform.requestPermission).not.toHaveBeenCalled();
    const done = f.componentInstance.enable();
    await key();
    const put = http.expectOne('/api/devices');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ platform: 'web', token: JSON.stringify(json) });
    put.flush(null);
    await done;
    await settle();
    expect(platform.subscribe).toHaveBeenCalledWith('AQID');
    expect(el('push-disable')).not.toBeNull();
  });

  it('does not subscribe when permission is refused', async () => {
    const { f, el, platform, settle, key } = setup({ granted: 'denied' });
    await key();
    const done = f.componentInstance.enable();
    await key();
    await done;
    await settle();
    expect(platform.subscribe).not.toHaveBeenCalled();
    expect(el('push-enable')).toBeNull();
    expect(el('push-card').textContent).toContain('push.blocked');
  });

  it('removes the subscription from the server and the browser', async () => {
    const { http, f, el, subscription, settle, key } = setup({ current: true });
    await key();
    http.expectOne('/api/devices').flush(null);
    await settle();
    const done = f.componentInstance.disable();
    await settle();
    const del = http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/devices');
    expect(del.request.params.get('token')).toBe(JSON.stringify(json));
    del.flush(null);
    await done;
    await settle();
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(el('push-enable')).not.toBeNull();
  });

  it('decodes the server key', () => {
    expect([...fromBase64Url('AQID')]).toEqual([1, 2, 3]);
  });
});
