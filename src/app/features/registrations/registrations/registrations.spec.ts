import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { RegistrationDetail, RegistrationListItem, RegistrationRequest } from '../../../core/registrations/registrations.api';
import { Register, validateFile, validateRegistration, MAX_FILE_BYTES } from '../register/register';
import { Registrations, validateNewCode, validateReason } from './registrations';

const req = (over: Partial<RegistrationRequest> = {}): RegistrationRequest => ({
  id: 'r1', pharmacyId: null, requestedCode: null, name: 'Al Amal', ownerName: 'Dr Mona', phone: '01001234567', licenseNo: 'L1', commercialRegister: 'C1', taxNo: 'T1',
  areaId: 'a1', address: '12 Street', latitude: 30.05, longitude: 31.23, status: 'pending', reason: null, reviewedBy: null, reviewedAt: null,
  createdAt: '2026-12-05T09:00:00Z', documents: [{ id: 'd1', kind: 'license', fileName: 'l.png' }, { id: 'd2', kind: 'tax_card', fileName: null }], ...over,
});
const item = (over: Partial<RegistrationRequest> = {}, possibleMatch = false): RegistrationListItem => ({ request: req(over), possibleMatch });
const match = (id: string, on: string[]) => ({ id, systemCode: 'PH-' + id, name: 'Known ' + id, phone: '0100', address: null, matchedOn: on });
const detail = (over: Partial<RegistrationDetail> = {}): RegistrationDetail => ({ request: req(), matches: [], requestedPharmacy: null, ...over });

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG(), provideRouter([])] });
  return TestBed.inject(HttpTestingController);
}
const url = (c: HttpTestingController, path: string, method = 'GET') => c.expectOne((r) => r.url.includes(path) && r.method === method);

type ReviewCmp = {
  open(it: RegistrationListItem): void; accept(d: RegistrationDetail): void; openReject(): void; reject(): void;
  target: string; newCode: string; reason: string; sendSms: boolean;
  detail(): RegistrationDetail | null; notice(): { severity: string; text: string } | null; reasonError(): string | null; codeError(): string | null; actionError(): string | null;
};

function openReview(items: RegistrationListItem[]) {
  const ctrl = setup();
  const f = TestBed.createComponent(Registrations);
  f.detectChanges();
  url(ctrl, '/admin/registrations').flush({ items, total: items.length });
  f.detectChanges();
  return { ctrl, f, el: f.nativeElement as HTMLElement, cmp: f.componentInstance as unknown as ReviewCmp };
}

function show(r: ReturnType<typeof openReview>, d: RegistrationDetail) {
  r.cmp.open(r.cmp.detail() as never ?? item());
  url(r.ctrl, '/admin/registrations/r1').flush(d);
  r.f.detectChanges();
}

describe('review validation', () => {
  it('a rejection reason needs 10 characters', () => {
    expect(validateReason('short')).toBe('registrations.err.reasonShort');
    expect(validateReason('          ')).toBe('registrations.err.reasonShort');
    expect(validateReason('The license is unreadable')).toBeNull();
    expect(validateReason('x'.repeat(501))).toBe('registrations.err.reasonLong');
  });
  it('a new code is optional but limited to safe characters', () => {
    expect(validateNewCode('')).toBeNull();
    expect(validateNewCode('PH-0042')).toBeNull();
    expect(validateNewCode('bad code!')).toBe('registrations.err.code');
  });
});

describe('Registrations screen', () => {
  it('lists requests and shows the possible-match chip only on matching rows', () => {
    const r = openReview([item({ id: 'r1' }, true), item({ id: 'r2', name: 'Other' }, false)]);
    const rows = r.el.querySelectorAll('[data-testid="reg-row"]');
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('[data-testid="match-chip"]')).not.toBeNull();
    expect(rows[1].querySelector('[data-testid="match-chip"]')).toBeNull();
    r.ctrl.verify();
  });

  it('opens the detail with documents, map link and preselects a strong match', () => {
    const r = openReview([item({}, true)]);
    r.cmp.open(item());
    url(r.ctrl, '/admin/registrations/r1').flush(detail({ matches: [match('m1', ['phone']), match('m2', ['phone', 'license'])] }));
    r.f.detectChanges();
    expect(r.cmp.target).toBe('m2');
    const body = document.body;
    expect(body.querySelectorAll('[data-testid="doc"]').length).toBe(2);
    expect(body.querySelector('[data-testid="map-link"]')?.getAttribute('href')).toContain('openstreetmap.org');
    expect(body.querySelectorAll('[data-testid="match"]').length).toBe(2);
  });

  it('accepting a match sends its pharmacy id and reports the code and the sent link', () => {
    const r = openReview([item()]);
    r.cmp.open(item());
    const d = detail({ matches: [match('m2', ['phone', 'license'])] });
    url(r.ctrl, '/admin/registrations/r1').flush(d);
    r.cmp.accept(d);
    const post = url(r.ctrl, '/admin/registrations/r1/accept', 'POST');
    expect(post.request.body).toEqual({ pharmacyId: 'm2' });
    post.flush({ detail: d, pharmacyId: 'm2', systemCode: 'PH-m2', passwordLinkSent: true });
    url(r.ctrl, '/admin/registrations');
    expect(r.cmp.notice()?.severity).toBe('success');
    expect(r.cmp.notice()?.text).toBe('registrations.accepted');
    expect(r.cmp.detail()).toBeNull();
  });

  it('accepting as a new pharmacy sends the chosen code and warns when the SMS could not be sent', () => {
    const r = openReview([item()]);
    r.cmp.open(item());
    const d = detail({ matches: [match('m1', ['name'])] });
    url(r.ctrl, '/admin/registrations/r1').flush(d);
    expect(r.cmp.target).toBe('');
    r.cmp.newCode = ' PH-777 ';
    r.cmp.accept(d);
    const post = url(r.ctrl, '/admin/registrations/r1/accept', 'POST');
    expect(post.request.body).toEqual({ newCode: 'PH-777' });
    post.flush({ detail: d, pharmacyId: 'p', systemCode: 'PH-777', passwordLinkSent: false });
    url(r.ctrl, '/admin/registrations');
    expect(r.cmp.notice()?.severity).toBe('warn');
  });

  it('a bad code is refused before anything is sent and a server conflict message is shown', () => {
    const r = openReview([item()]);
    r.cmp.open(item());
    const d = detail();
    url(r.ctrl, '/admin/registrations/r1').flush(d);
    r.cmp.newCode = 'bad code!';
    r.cmp.accept(d);
    r.ctrl.expectNone((x) => x.url.includes('/accept'));
    expect(r.cmp.codeError()).toBe('registrations.err.code');
    r.cmp.newCode = 'PH-1';
    r.cmp.accept(d);
    url(r.ctrl, '/accept', 'POST').flush({ error: 'This pharmacy code is already used' }, { status: 409, statusText: 'Conflict' });
    expect(r.cmp.actionError()).toBe('This pharmacy code is already used');
  });

  it('a request for an existing code is accepted with no body', () => {
    const r = openReview([item({ requestedCode: 'PH-7', name: null })]);
    r.cmp.open(item());
    const d = detail({ request: req({ requestedCode: 'PH-7', name: null }), requestedPharmacy: match('m7', ['code']) });
    url(r.ctrl, '/admin/registrations/r1').flush(d);
    r.f.detectChanges();
    expect(document.body.querySelector('[data-testid="requested"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="match"]')).toBeNull();
    r.cmp.accept(d);
    expect(url(r.ctrl, '/accept', 'POST').request.body).toEqual({});
  });

  it('reject needs a reason, sends the SMS switch, and closes on success', () => {
    const r = openReview([item()]);
    r.cmp.open(item());
    url(r.ctrl, '/admin/registrations/r1').flush(detail());
    r.cmp.openReject();
    r.cmp.reason = 'too short';
    r.cmp.reject();
    r.ctrl.expectNone((x) => x.url.includes('/reject'));
    expect(r.cmp.reasonError()).toBe('registrations.err.reasonShort');

    r.cmp.reason = '  The license photo is unreadable  ';
    r.cmp.sendSms = true;
    r.cmp.reject();
    const post = url(r.ctrl, '/admin/registrations/r1/reject', 'POST');
    expect(post.request.body).toEqual({ reason: 'The license photo is unreadable', sendSms: true });
    post.flush({ detail: detail(), smsSent: true });
    url(r.ctrl, '/admin/registrations');
    expect(r.cmp.notice()?.severity).toBe('success');
    expect(r.cmp.detail()).toBeNull();
  });

  it('shows the decision instead of the buttons for a request that is already decided', () => {
    const r = openReview([item({ status: 'rejected', reason: 'Expired license' })]);
    r.cmp.open(item());
    url(r.ctrl, '/admin/registrations/r1').flush(detail({ request: req({ status: 'rejected', reason: 'Expired license' }) }));
    r.f.detectChanges();
    expect(document.body.querySelector('[data-testid="accept"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="decided"]')?.textContent).toContain('Expired license');
  });
});

describe('registration form validation', () => {
  const png = (size = 10, type = 'image/png') => new File([new Uint8Array(size)], 'x.png', { type });
  const form = { phone: '0100 123 4567', requestedCode: '', name: 'A', ownerName: 'B', licenseNo: 'L', commercialRegister: 'C', taxNo: 'T', areaId: 'a1', address: 'S', latitude: null, longitude: null };
  const files = () => ({ license: png(), commercialRegister: png(), taxCard: png(), other: [] as File[] });

  it('accepts a complete new pharmacy', () => expect(validateRegistration(form, files())).toEqual({}));
  it('an existing code needs only a phone', () => {
    expect(validateRegistration({ ...form, requestedCode: 'PH-1', name: '' }, { license: null, commercialRegister: null, taxCard: null, other: [] })).toEqual({});
    expect(validateRegistration({ ...form, requestedCode: 'PH-1', phone: '12' }, files())).toEqual({ phone: 'register.err.phone' });
  });
  it('requires every detail, the area and the three documents', () => {
    const e = validateRegistration({ ...form, name: ' ', areaId: '', taxNo: '' }, { ...files(), license: null });
    expect(e).toEqual({ name: 'register.err.required', taxNo: 'register.err.required', areaId: 'register.err.area', license: 'register.err.fileRequired' });
  });
  it('checks file type and size like the server', () => {
    expect(validateFile(png(10, 'application/x-msdownload'), true)).toBe('register.err.fileType');
    expect(validateFile(png(MAX_FILE_BYTES + 1), true)).toBe('register.err.fileSize');
    expect(validateFile(png(0), true)).toBe('register.err.fileType');
    expect(validateFile(null, false)).toBeNull();
  });
  it('the map pin needs both numbers in range and at most three other files', () => {
    expect(validateRegistration({ ...form, latitude: 30 }, files())).toEqual({ location: 'register.err.location' });
    expect(validateRegistration({ ...form, latitude: 95, longitude: 31 }, files())).toEqual({ location: 'register.err.location' });
    expect(validateRegistration({ ...form, latitude: 30, longitude: 31 }, files())).toEqual({});
    expect(validateRegistration(form, { ...files(), other: [png(), png(), png(), png()] })).toEqual({ other: 'register.err.otherCount' });
  });
});

describe('Register page', () => {
  type Cmp = { form: Record<string, unknown>; files: Record<string, unknown>; hasCode: boolean; send(): void; check(): void; statusId: string; statusPhone: string; errors(): Record<string, string>; submitted(): { id: string } | null; status(): { status: string } | null; formError(): string | null };
  function page() {
    const ctrl = setup();
    const f = TestBed.createComponent(Register);
    f.detectChanges();
    url(ctrl, '/public/registrations/areas').flush([{ id: 'a1', code: 'A1', nameEn: 'Nasr City', nameAr: 'مدينة نصر' }]);
    f.detectChanges();
    return { ctrl, f, cmp: f.componentInstance as unknown as Cmp };
  }
  const file = () => new File([new Uint8Array(5)], 'x.png', { type: 'image/png' });

  it('does not send an incomplete form and shows the errors', () => {
    const p = page();
    p.cmp.send();
    p.ctrl.expectNone((r) => r.method === 'POST');
    expect(p.cmp.errors()['phone']).toBe('register.err.phone');
    expect(p.cmp.errors()['license']).toBe('register.err.fileRequired');
  });

  it('sends multipart with the files under the names the server expects', () => {
    const p = page();
    Object.assign(p.cmp.form, { phone: '01001234567', name: 'Al Amal', ownerName: 'Mona', licenseNo: 'L', commercialRegister: 'C', taxNo: 'T', areaId: 'a1', address: 'S' });
    Object.assign(p.cmp.files, { license: file(), commercialRegister: file(), taxCard: file() });
    p.cmp.send();
    const post = url(p.ctrl, '/public/registrations', 'POST');
    const body = post.request.body as FormData;
    expect(body.get('phone')).toBe('01001234567');
    expect(body.get('areaId')).toBe('a1');
    expect(body.get('license')).toBeInstanceOf(File);
    expect(body.get('taxCard')).toBeInstanceOf(File);
    // the commercial register number (text) and its document (file) share one field name and both must be sent
    const cr = body.getAll('commercialRegister');
    expect(cr.length).toBe(2);
    expect(cr.filter((x) => typeof x === 'string')).toEqual(['C']);
    expect(cr.filter((x) => x instanceof File).length).toBe(1);
    expect(body.has('requestedCode')).toBe(false);
    post.flush({ id: 'id-1', status: 'pending', reason: null, createdAt: 'x', reviewedAt: null });
    expect(p.cmp.submitted()?.id).toBe('id-1');
    expect(p.cmp.statusId).toBe('id-1');
  });

  it('with an existing code it sends only the phone and the code', () => {
    const p = page();
    p.cmp.hasCode = true;
    Object.assign(p.cmp.form, { phone: '01001234567', requestedCode: 'PH-7' });
    p.cmp.send();
    const body = url(p.ctrl, '/public/registrations', 'POST').request.body as FormData;
    expect(body.get('requestedCode')).toBe('PH-7');
    expect(body.has('name')).toBe(false);
  });

  it('shows the server message for a conflict and a clear text for the rate limit', () => {
    const p = page();
    p.cmp.hasCode = true;
    Object.assign(p.cmp.form, { phone: '01001234567', requestedCode: 'PH-7' });
    p.cmp.send();
    url(p.ctrl, '/public/registrations', 'POST').flush({ error: 'A request for this phone number is already waiting' }, { status: 409, statusText: 'Conflict' });
    expect(p.cmp.formError()).toBe('A request for this phone number is already waiting');
    p.cmp.send();
    url(p.ctrl, '/public/registrations', 'POST').flush({}, { status: 429, statusText: 'Too Many' });
    expect(p.cmp.formError()).toBe('register.err.tooMany');
  });

  it('checks the status with the request number and the phone', () => {
    const p = page();
    p.cmp.statusId = 'id-1';
    p.cmp.statusPhone = '01001234567';
    p.cmp.check();
    const get = url(p.ctrl, '/public/registrations/id-1');
    expect(get.request.params.get('phone')).toBe('01001234567');
    get.flush({ id: 'id-1', status: 'rejected', reason: 'No license', createdAt: 'x', reviewedAt: 'y' });
    expect(p.cmp.status()?.status).toBe('rejected');
  });
});
