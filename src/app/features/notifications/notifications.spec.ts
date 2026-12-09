import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { NotificationsApi, dayRange, reportRows, smsStatus } from '../../core/notifications/notifications.api';
import { Inbox } from './inbox/inbox';
import { SmsReport } from './sms-report/sms-report';

function setup(permissions: string[] = [], lang: 'en' | 'ar' = 'en') {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.includes(p) } },
      { provide: I18nService, useValue: { lang: () => lang, t: (k: string) => k, translate: (k: string) => k } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

const note = (id: string, readAt: string | null) => ({
  id, eventType: 'order.accepted', titleEn: 'Order accepted', titleAr: 'تم قبول الطلب', bodyEn: 'Body', bodyAr: 'نص', refType: null, refId: null, readAt, createdAt: '2026-12-06T10:00:00Z',
});

describe('notification helpers', () => {
  it('reads the status the backend sends as a number or a name', () => {
    expect(smsStatus(0)).toBe('queued');
    expect(smsStatus(3)).toBe('failed');
    expect(smsStatus('Delivered')).toBe('delivered');
  });
  it('builds one row per type with a column per status', () => {
    expect(reportRows([{ eventType: 'b', status: 1, count: 2 }, { eventType: 'a', status: 3, count: 1 }, { eventType: 'b', status: 2, count: 5 }])).toEqual([
      { eventType: 'a', queued: 0, sent: 0, delivered: 0, failed: 1, total: 1 },
      { eventType: 'b', queued: 0, sent: 2, delivered: 5, failed: 0, total: 7 },
    ]);
  });
  it('covers both whole days and leaves empty dates out', () => {
    const p = dayRange('2026-12-01', '');
    expect(p.get('from')).toBe('2026-12-01T00:00:00Z');
    expect(p.has('to')).toBe(false);
  });
});

describe('Inbox', () => {
  it('marks one notification read and lowers the badge', () => {
    const http = setup();
    const f = TestBed.createComponent(Inbox);
    f.detectChanges();
    http.expectOne('/api/notifications/unread-count').flush({ count: 1 });
    http.expectOne((r) => r.url === '/api/notifications').flush([note('n1', null), note('n2', '2026-12-06T11:00:00Z')]);
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('[data-testid="notification"]').length).toBe(2);
    expect(f.nativeElement.querySelectorAll('[data-testid="mark-read"]').length).toBe(1);

    f.nativeElement.querySelector('[data-testid="mark-read"] button').click();
    http.expectOne('/api/notifications/n1/read').flush(null);
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('[data-testid="mark-read"]').length).toBe(0);
    expect(TestBed.inject(NotificationsApi).unread()).toBe(0);
  });

  it('shows the Arabic text when the language is Arabic and asks for unread only on that tab', () => {
    const http = setup([], 'ar');
    const f = TestBed.createComponent(Inbox);
    f.detectChanges();
    http.expectOne('/api/notifications/unread-count').flush({ count: 1 });
    http.expectOne((r) => r.url === '/api/notifications').flush([note('n1', null)]);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('تم قبول الطلب');
    f.componentInstance.setUnreadOnly(true);
    const r = http.expectOne((x) => x.url === '/api/notifications');
    expect(r.request.params.get('unreadOnly')).toBe('true');
    r.flush([]);
  });
});

describe('SmsReport', () => {
  const open = (permissions: string[]) => {
    const http = setup(permissions);
    const f = TestBed.createComponent(SmsReport);
    f.detectChanges();
    http.expectOne((r) => r.url === '/api/sms/report').flush([{ eventType: 'order.accepted', status: 3, count: 1 }]);
    const list = http.expectOne((r) => r.url === '/api/sms/messages');
    expect(list.request.params.get('status')).toBe('failed');
    list.flush({ items: [{ id: 'm1', recipientPhone: '+200000000', eventType: 'order.accepted', status: 3, error: 'x', attempts: 3, createdAt: '2026-12-06T10:00:00Z' }], total: 1 });
    f.detectChanges();
    return { http, f };
  };

  it('hides resend without the permission', () => {
    const { f } = open(['sms.view']);
    expect(f.nativeElement.querySelectorAll('[data-testid="row"]').length).toBe(1);
    expect(f.nativeElement.querySelector('[data-testid="resend"]')).toBeNull();
  });

  it('resends a failed message and reloads', () => {
    const { http, f } = open(['sms.view', 'sms.resend']);
    f.nativeElement.querySelector('[data-testid="resend"] button').click();
    http.expectOne('/api/sms/messages/m1/resend').flush({});
    http.expectOne((r) => r.url === '/api/sms/report').flush([]);
    http.expectOne((r) => r.url === '/api/sms/messages').flush({ items: [], total: 0 });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-testid="no-failed"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('[data-testid="notice"]').textContent).toContain('sms.resent');
  });
});
