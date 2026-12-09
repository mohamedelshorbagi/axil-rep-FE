import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { Offer, OfferDraft, emptyDraft, offerActions, toInput, validateOffer } from '../../../core/offers/offers.api';
import { MyPoints } from '../my-points/my-points';
import { Offers } from './offers';

const offer = (over: Partial<Offer> = {}): Offer => ({
  id: 'o1', titleEn: 'Winter', titleAr: 'الشتاء', bodyEn: 'Save', bodyAr: null, startsAt: '2026-12-10T08:00:00Z', endsAt: '2026-12-20T08:00:00Z', channel: 'push', areaId: null,
  smsEstimatedCount: null, smsEstimatedCost: null, status: 'draft', sentAt: null, createdAt: '2026-12-07T08:00:00Z', ...over,
});
const good = (): OfferDraft => ({ ...emptyDraft(), titleEn: 'A', titleAr: 'ب', startsAt: '2026-12-10T08:00', endsAt: '2026-12-20T08:00' });
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('offer helpers', () => {
  it('checks the form', () => {
    expect(validateOffer(good())).toBeNull();
    expect(validateOffer({ ...good(), titleAr: ' ' })).toBe('offers.err.titles');
    expect(validateOffer({ ...good(), bodyEn: 'x'.repeat(1001) })).toBe('offers.err.body');
    expect(validateOffer({ ...good(), endsAt: '' })).toBe('offers.err.dates');
    expect(validateOffer({ ...good(), endsAt: '2026-12-10T08:00' })).toBe('offers.err.order');
    expect(validateOffer({ ...good(), channel: 'fax' })).toBe('offers.err.channel');
  });
  it('sends trimmed text, empty messages as null and the area or null', () => {
    const i = toInput({ ...good(), titleEn: ' A ', bodyEn: ' ', areaId: '' });
    expect(i).toMatchObject({ titleEn: 'A', bodyEn: null, bodyAr: null, areaId: null, channel: 'push' });
    expect(i.startsAt).toMatch(/Z$/);
  });
  it('allows only drafts to be edited, sent or deleted, and anything not cancelled to be cancelled', () => {
    expect(offerActions('draft')).toMatchObject({ edit: true, send: true, remove: true, cancel: true });
    expect(offerActions('sent')).toMatchObject({ edit: false, send: false, remove: false, cancel: true });
    expect(offerActions('cancelled').cancel).toBe(false);
  });
});

function setup<T>(cmp: new () => T) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(cmp);
  return { ctrl, f };
}

describe('Offers screen', () => {
  function open() {
    const { ctrl, f } = setup(Offers);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/desk/offers')).flush([offer(), offer({ id: 'o2', status: 'sent', titleEn: 'Sent one' })]);
    ctrl.expectOne((r) => r.url.endsWith('/public/registrations/areas')).flush([]);
    f.detectChanges();
    return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as { startNew(): void; save(): void; showPreview(o: Offer): void; send(o: Offer): void; form(): OfferDraft | null } };
  }

  it('shows draft actions only on drafts', () => {
    const { el } = open();
    const cards = el.querySelectorAll('[data-testid="offer"]');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('[data-testid="send"]')).not.toBeNull();
    expect(cards[1].querySelector('[data-testid="send"]')).toBeNull();
    expect(cards[1].querySelector('[data-testid="cancel"]')).not.toBeNull();
  });

  it('does not save a bad form, then creates the offer', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.startNew(); cmp.save();
    ctrl.expectNone((r) => r.method === 'POST');
    f.detectChanges();
    expect(q(el, 'form-error')).not.toBeNull();
    Object.assign(cmp.form()!, good());
    cmp.save();
    const post = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/desk/offers'));
    expect(post.request.body).toMatchObject({ titleEn: 'A', channel: 'push', areaId: null });
    post.flush(offer());
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/desk/offers')).flush([]);
  });

  it('previews the audience and sends once, then shows the counts', () => {
    const { ctrl, f, el, cmp } = open();
    cmp.showPreview(offer({ channel: 'push_sms' }));
    ctrl.expectOne((r) => r.url.endsWith('/desk/offers/o1/preview')).flush({ recipients: 12, smsCount: 10, smsCostPerMessage: 0.5, smsEstimatedCost: 5 });
    f.detectChanges();
    expect(q(el, 'preview')?.textContent).toContain('12');
    cmp.send(offer());
    ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/desk/offers/o1/send')).flush({ offer: offer({ status: 'sent' }), notified: 12, failed: 0, smsAttempted: 10 });
    ctrl.expectOne((r) => r.method === 'GET' && r.url.endsWith('/desk/offers')).flush([]);
    f.detectChanges();
    expect(q(el, 'notice')).not.toBeNull();
  });
});

describe('MyPoints screen', () => {
  it('shows the balance, the running offers and the history', () => {
    const { ctrl, f } = setup(MyPoints);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/points') && r.method === 'GET').flush({ pharmacyId: 'ph', balance: 120, balanceEgp: 12, egpPerPoint: 10, pointValueEgp: 0.1, expiryMonths: 12, nextExpiry: '2027-06-01T00:00:00Z' });
    ctrl.expectOne((r) => r.url.endsWith('/offers/active')).flush([offer({ status: 'sent' })]);
    ctrl.expectOne((r) => r.url.endsWith('/points/ledger')).flush({ items: [{ id: 1, type: 'earn', points: 50, refType: 'order', refId: null, expiresAt: null, note: null, createdAt: '2026-12-01T10:00:00Z' }, { id: 2, type: 'redeem', points: -20, refType: null, refId: null, expiresAt: null, note: null, createdAt: '2026-12-02T10:00:00Z' }], total: 2 });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(q(el, 'points')?.textContent).toContain('120');
    expect(q(el, 'worth')?.textContent).toContain('12.00');
    expect(el.querySelectorAll('[data-testid="offer"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="entry"]').length).toBe(2);
    expect(q(el, 'no-offers')).toBeNull();
  });
});
