import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { AuthService } from '../../../core/auth/auth.service';
import { Doctor, cleanInput, emptyInput, validateAssign, validateDoctor } from '../../../core/doctors/doctors.api';
import { Doctors } from './doctors';
import { Territories } from '../territories/territories';

const doc = (over: Partial<Doctor> = {}): Doctor => ({
  id: 'd1', code: 'D-1', fullName: 'Ahmed Ali', title: 'Dr', specialtyId: 's1', classId: 'c1', areaId: 'a1', phone: '0100', clinicAddress: 'Nasr City', latitude: null, longitude: null,
  patientsPerWeek: 30, isPrescriber: true, visitDays: [1, 3], visitFrom: '10:00', visitTo: '14:00', active: true, repId: null, repName: null, pharmacyCount: 0, ...over,
});
const master = [{ id: 'a1', code: 'A', nameEn: 'Cairo', nameAr: 'القاهرة', active: true, parentId: null, kind: null, sortOrder: null }];
const specialties = [{ id: 's1', code: 'S', nameEn: 'Cardiology', nameAr: 'قلب', active: true, parentId: null, kind: null, sortOrder: null }];
const classes = [
  { id: 'c1', code: 'A', nameEn: 'Class A', nameAr: 'أ', active: true, parentId: null, kind: 'doctor', sortOrder: null },
  { id: 'c2', code: 'A', nameEn: 'Pharm A', nameAr: 'ص', active: true, parentId: null, kind: 'pharmacy', sortOrder: null },
];
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('doctor helpers', () => {
  const ok = () => ({ ...emptyInput(), fullName: 'Dr X' });

  it('checks the form the way the server does', () => {
    expect(validateDoctor(ok())).toBeNull();
    expect(validateDoctor({ ...ok(), fullName: '  ' })).toBe('doctors.err.name');
    expect(validateDoctor({ ...ok(), fullName: 'x'.repeat(201) })).toBe('doctors.err.name');
    expect(validateDoctor({ ...ok(), code: 'x'.repeat(41) })).toBe('doctors.err.code');
    expect(validateDoctor({ ...ok(), phone: 'x'.repeat(201) })).toBe('doctors.err.long');
    expect(validateDoctor({ ...ok(), patientsPerWeek: -1 })).toBe('doctors.err.patients');
    expect(validateDoctor({ ...ok(), patientsPerWeek: 1.5 })).toBe('doctors.err.patients');
    expect(validateDoctor({ ...ok(), latitude: 30 })).toBe('doctors.err.position');
    expect(validateDoctor({ ...ok(), latitude: 95, longitude: 10 })).toBe('doctors.err.positionRange');
    expect(validateDoctor({ ...ok(), visitFrom: '10:00' })).toBe('doctors.err.window');
    expect(validateDoctor({ ...ok(), visitFrom: '14:00', visitTo: '10:00' })).toBe('doctors.err.windowOrder');
    expect(validateDoctor({ ...ok(), visitFrom: '10:00', visitTo: '14:00' })).toBeNull();
  });

  it('cleans the form before sending', () => {
    const c = cleanInput({ ...ok(), fullName: '  Dr X ', code: '  ', title: ' Prof ', visitFrom: '', visitTo: '', visitDays: [3, 1, 3] });
    expect(c).toMatchObject({ fullName: 'Dr X', code: null, title: 'Prof', visitFrom: null, visitTo: null, visitDays: [1, 3] });
    expect(cleanInput({ ...ok(), visitDays: [] }).visitDays).toBeNull();
  });

  it('limits the assignment reason', () => {
    expect(validateAssign('moved')).toBeNull();
    expect(validateAssign('x'.repeat(501))).toBe('doctors.err.reasonLong');
  });
});

type Cmp = {
  toggle(d: Doctor): void; openForm(d: Doctor | null): void; save(): void; assign(d: Doctor): void; link(d: Doctor, o: unknown): void; unlink(d: Doctor, p: unknown): void;
  findPharmacies(): void; reload(): void; form(): Record<string, unknown> | null; formError(): string | null; serverError(): string | null; notice(): { severity: string; text: string } | null;
  repId: string; reason: string; pharmacySearch: string; filters: Record<string, unknown>;
};

function open(perms: string[] = ['doctors.manage'], list: Doctor[] = [doc()]) {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
  vi.spyOn(TestBed.inject(AuthService), 'hasPermission').mockImplementation((p: string) => perms.includes(p));
  const ctrl = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Doctors);
  f.detectChanges();
  ctrl.expectOne((r) => r.url.endsWith('/doctors') && r.params.get('take') === '20').flush({ items: list, total: list.length });
  ctrl.expectOne((r) => r.url.endsWith('/master/areas')).flush(master);
  ctrl.expectOne((r) => r.url.endsWith('/master/specialties')).flush(specialties);
  ctrl.expectOne((r) => r.url.endsWith('/master/classes')).flush(classes);
  if (perms.includes('doctors.manage')) ctrl.expectOne((r) => r.url.endsWith('/doctors/lookups/reps')).flush([{ id: 'r1', fullName: 'Mona' }, { id: 'r2', fullName: 'Karim' }]);
  f.detectChanges();
  const cmp = f.componentInstance as unknown as Cmp;
  const el = f.nativeElement as HTMLElement;
  const show = (pharmacies: unknown[] = [], history: unknown[] = []) => {
    cmp.toggle(list[0]);
    ctrl.expectOne((r) => r.url.endsWith('/doctors/d1/pharmacies')).flush(pharmacies);
    if (perms.includes('doctors.manage')) ctrl.expectOne((r) => r.url.endsWith('/doctors/d1/assignments')).flush(history);
    f.detectChanges();
  };
  return { ctrl, f, el, cmp, show };
}

describe('Doctors', () => {
  it('lists doctors with specialty, doctor class only and current rep', () => {
    const { el } = open(['doctors.manage'], [doc({ repId: 'r1', repName: 'Mona' }), doc({ id: 'd2', fullName: 'Sara', active: false })]);
    const rows = el.querySelectorAll('[data-testid="doctor"]');
    expect(rows.length).toBe(2);
    expect(q(rows[0] as HTMLElement, 'rep')?.textContent).toBe('Mona');
    expect(q(rows[0] as HTMLElement, 'class')?.textContent).toContain('Class A');
    expect(q(rows[1] as HTMLElement, 'inactive-tag')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="f-class"] option').length).toBe(2);   // "any" and the one doctor class
  });

  it('says so when nothing matches', () => {
    expect(q(open(['doctors.manage'], []).el, 'empty')).not.toBeNull();
  });

  it('shows the details, the visit window and the linked pharmacies', () => {
    const { el, show } = open();
    show([{ pharmacyId: 'p1', systemCode: 'PH-1', name: 'Al Nour', appRegistered: false, areaId: null }]);
    expect(q(el, 'window')?.textContent).toContain('10:00-14:00');
    expect(q(el, 'pharmacy')?.textContent).toContain('Al Nour');
    expect(q(el, 'pharmacy')?.textContent).toContain('doctors.notRegistered');
  });

  it('gives a rep a read-only view', () => {
    const { el, show } = open(['doctors.view']);
    expect(q(el, 'add')).toBeNull();
    expect(q(el, 'f-rep')).toBeNull();
    show([{ pharmacyId: 'p1', systemCode: 'PH-1', name: 'Al Nour', appRegistered: true, areaId: null }]);
    expect(q(el, 'edit')).toBeNull();
    expect(q(el, 'unlink')).toBeNull();
    expect(q(el, 'assign')).toBeNull();
  });

  it('searches with the filters', () => {
    const { ctrl, cmp } = open();
    cmp.filters['search'] = ' Ahmed '; cmp.filters['unassigned'] = true; cmp.filters['areaId'] = 'a1';
    cmp.reload();
    const req = ctrl.expectOne((r) => r.url.endsWith('/doctors'));
    expect(req.request.params.get('search')).toBe('Ahmed');
    expect(req.request.params.get('unassigned')).toBe('true');
    expect(req.request.params.get('areaId')).toBe('a1');
    req.flush({ items: [], total: 0 });
  });

  it('adds a doctor after the form checks pass and reloads the list', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(null);
    cmp.save();
    expect(cmp.formError()).toBe('doctors.err.name');
    cmp.form()!['fullName'] = '  Dr New ';
    cmp.form()!['visitFrom'] = '14:00'; cmp.form()!['visitTo'] = '10:00';
    cmp.save();
    expect(cmp.formError()).toBe('doctors.err.windowOrder');
    cmp.form()!['visitFrom'] = '10:00'; cmp.form()!['visitTo'] = '14:00';
    cmp.save();
    const req = ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/doctors'));
    expect(req.request.body).toMatchObject({ fullName: 'Dr New', visitFrom: '10:00', visitTo: '14:00', code: null });
    req.flush(doc());
    expect(cmp.form()).toBeNull();
    ctrl.expectOne((r) => r.url.endsWith('/doctors') && r.method === 'GET').flush({ items: [], total: 0 });
  });

  it('shows the server message when the code is already used', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(null);
    cmp.form()!['fullName'] = 'Dr New';
    cmp.save();
    ctrl.expectOne((r) => r.method === 'POST').flush({ error: 'That code is already used by another doctor' }, { status: 409, statusText: 'Conflict' });
    expect(cmp.serverError()).toBe('That code is already used by another doctor');
    expect(cmp.form()).not.toBeNull();
  });

  it('edits a doctor with the existing values', () => {
    const { ctrl, cmp } = open();
    cmp.openForm(doc());
    expect(cmp.form()!['fullName']).toBe('Ahmed Ali');
    cmp.form()!['patientsPerWeek'] = 50;
    cmp.save();
    const req = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/doctors/d1'));
    expect(req.request.body).toMatchObject({ patientsPerWeek: 50, visitDays: [1, 3] });
    req.flush(doc({ patientsPerWeek: 50 }));
    ctrl.expectOne((r) => r.url.endsWith('/doctors') && r.method === 'GET').flush({ items: [], total: 0 });
  });

  it('assigns a rep with a reason and shows the new history', () => {
    const { ctrl, f, el, cmp, show } = open();
    show();
    cmp.repId = 'r1'; cmp.reason = 'new area';
    cmp.assign(doc());
    const req = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/doctors/d1/rep'));
    expect(req.request.body).toEqual({ repId: 'r1', reason: 'new area' });
    req.flush(doc({ repId: 'r1', repName: 'Mona' }));
    ctrl.expectOne((r) => r.url.endsWith('/doctors/d1/pharmacies')).flush([]);
    ctrl.expectOne((r) => r.url.endsWith('/doctors/d1/assignments')).flush([{ id: 'h1', repId: 'r1', repName: 'Mona', assignedAt: '2026-12-06T10:00:00Z', assignedBy: null, endedAt: null, reason: 'new area' }]);
    f.detectChanges();
    expect(q(el, 'rep')?.textContent).toBe('Mona');
    expect(q(el, 'history-item')?.textContent).toContain('Mona');
    expect(cmp.notice()?.severity).toBe('success');
  });

  it('can take a doctor off a rep and refuses a too-long reason', () => {
    const { ctrl, cmp, show } = open(['doctors.manage'], [doc({ repId: 'r1', repName: 'Mona' })]);
    show();
    cmp.repId = ''; cmp.reason = 'x'.repeat(501);
    cmp.assign(doc({ repId: 'r1' }));
    expect(cmp.formError()).toBe('doctors.err.reasonLong');
    ctrl.expectNone((r) => r.method === 'PUT');
    cmp.reason = 'left';
    cmp.assign(doc({ repId: 'r1' }));
    expect(ctrl.expectOne((r) => r.method === 'PUT').request.body).toEqual({ repId: null, reason: 'left' });
  });

  it('links a found pharmacy and unlinks one', () => {
    const { ctrl, f, el, cmp, show } = open();
    show([{ pharmacyId: 'p1', systemCode: 'PH-1', name: 'Al Nour', appRegistered: true, areaId: null }]);
    cmp.pharmacySearch = 'nour';
    cmp.findPharmacies();
    ctrl.expectOne((r) => r.url.endsWith('/doctors/lookups/pharmacies') && r.params.get('search') === 'nour')
      .flush([{ id: 'p1', systemCode: 'PH-1', name: 'Al Nour', areaId: null }, { id: 'p2', systemCode: 'PH-2', name: 'Al Amal', areaId: null }]);
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="option"]').length).toBe(1);   // the linked one is not offered again
    cmp.link(doc(), { id: 'p2' });
    ctrl.expectOne((r) => r.method === 'POST' && r.url.endsWith('/doctors/d1/pharmacies')).flush([
      { pharmacyId: 'p1', systemCode: 'PH-1', name: 'Al Nour', appRegistered: true, areaId: null }, { pharmacyId: 'p2', systemCode: 'PH-2', name: 'Al Amal', appRegistered: true, areaId: null }]);
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="pharmacy"]').length).toBe(2);
    cmp.unlink(doc(), { pharmacyId: 'p1' });
    ctrl.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/doctors/d1/pharmacies/p1')).flush([
      { pharmacyId: 'p2', systemCode: 'PH-2', name: 'Al Amal', appRegistered: true, areaId: null }]);
    f.detectChanges();
    expect(el.querySelectorAll('[data-testid="pharmacy"]').length).toBe(1);
  });
});

describe('Territories', () => {
  it('loads a rep’s areas and saves the changed selection', () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), providePrimeNG()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(Territories);
    f.detectChanges();
    ctrl.expectOne((r) => r.url.endsWith('/doctors/lookups/reps')).flush([{ id: 'r1', fullName: 'Mona' }]);
    ctrl.expectOne((r) => r.url.endsWith('/master/areas')).flush([...master, { ...master[0], id: 'a2', nameEn: 'Giza' }]);
    const cmp = f.componentInstance as unknown as { pick(id: string): void; toggle(id: string): void; save(): void; notice(): { severity: string } | null };
    cmp.pick('r1');
    ctrl.expectOne((r) => r.url.endsWith('/reps/r1/areas') && r.method === 'GET').flush(['a1']);
    f.detectChanges();
    const boxes = (f.nativeElement as HTMLElement).querySelectorAll('[data-testid="area"]') as NodeListOf<HTMLInputElement>;
    expect(boxes.length).toBe(2);
    expect(boxes[0].checked).toBe(true);
    cmp.toggle('a2'); cmp.toggle('a1');
    cmp.save();
    const req = ctrl.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/reps/r1/areas'));
    expect(req.request.body).toEqual({ areaIds: ['a2'] });
    req.flush(['a2']);
    expect(cmp.notice()?.severity).toBe('success');
  });
});
