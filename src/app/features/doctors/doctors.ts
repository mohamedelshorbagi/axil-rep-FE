import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { AdminApi, MasterItem } from '../../core/admin/admin.api';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  AssignmentEntry, Doctor, DoctorFilters, DoctorInput, DoctorsApi, LinkedPharmacy, MAX_REASON, PharmacyOption, RepOption, WEEKDAYS,
  cleanInput, emptyInput, toInput, validateAssign, validateDoctor,
} from '../../core/doctors/doctors.api';

const PAGE_SIZE = 20;

/** The server's own words for a refused action (400, 403 or 409), or null. */
function apiMessage(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse) || ![400, 403, 409].includes(e.status)) return null;
  const m = (e.error as { error?: unknown } | null)?.error;
  return typeof m === 'string' ? m : null;
}

/** Doctors: a searchable list, manual add and edit, linked pharmacies, assigning and moving a doctor to a rep with its history. */
@Component({
  selector: 'app-doctors',
  imports: [FormsModule, DatePipe, Button, Checkbox, Dialog, InputNumber, InputText, Message, Paginator, Tag, TPipe],
  templateUrl: './doctors.html',
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 0.75rem; }
    .check { display: inline-flex; gap: 0.4rem; align-items: center; }
    .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .doc { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .end { margin-inline-start: auto; }
    .detail { margin-top: 0.6rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .plain { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .small { font-size: 0.9rem; margin: 0; }
    .form { display: flex; flex-direction: column; gap: 0.4rem; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
    fieldset { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; }
    .err { color: var(--p-red-500, #ef4444); }
  `,
})
export class Doctors implements OnInit {
  private readonly api = inject(DoctorsApi);
  private readonly admin = inject(AdminApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_REASON;
  protected readonly weekdays = WEEKDAYS;
  protected readonly canManage = this.auth.hasPermission('doctors.manage');
  protected readonly lang = this.i18n.lang;

  protected readonly items = signal<Doctor[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly areas = signal<MasterItem[]>([]);
  protected readonly specialties = signal<MasterItem[]>([]);
  protected readonly classes = signal<MasterItem[]>([]);
  protected readonly reps = signal<RepOption[]>([]);

  protected readonly openId = signal<string | null>(null);
  protected readonly pharmacies = signal<LinkedPharmacy[]>([]);
  protected readonly history = signal<AssignmentEntry[]>([]);
  protected readonly options = signal<PharmacyOption[]>([]);
  protected readonly form = signal<DoctorInput | null>(null);
  protected readonly editing = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected filters: DoctorFilters = { search: '', areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
  protected pharmacySearch = '';
  protected repId = '';
  protected reason = '';

  /** Optional so the screen also works outside the router. */
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    if (this.route) {
      // Emits at once, and again when the top bar search opens a result while this screen is already shown.
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        this.filters.search = params.get('search') ?? '';
        this.reload();
      });
    } else {
      this.load();
    }
    this.admin.listMaster('areas', false).subscribe({ next: (r) => this.areas.set(r.filter((x) => x.active)), error: () => undefined });
    this.admin.listMaster('specialties', false).subscribe({ next: (r) => this.specialties.set(r.filter((x) => x.active)), error: () => undefined });
    this.admin.listMaster('classes', false).subscribe({ next: (r) => this.classes.set(r.filter((x) => x.active && x.kind === 'doctor')), error: () => undefined });
    if (this.canManage) this.api.reps().subscribe({ next: (r) => this.reps.set(r), error: () => undefined });
  }

  protected name(m: MasterItem): string { return this.lang() === 'ar' ? m.nameAr : m.nameEn; }
  protected lookup(list: MasterItem[], id: string | null): string { const m = list.find((x) => x.id === id); return m ? this.name(m) : ''; }
  protected dayName(d: number): string { return this.i18n.t(`doctors.day.${d}`); }
  protected dayNames(days: number[]): string { return days.map((d) => this.dayName(d)).join(', '); }
  protected hasDay(f: DoctorInput, d: number): boolean { return f.visitDays?.includes(d) ?? false; }
  protected toggleDay(f: DoctorInput, d: number): void {
    const cur = new Set(f.visitDays ?? []);
    if (cur.has(d)) cur.delete(d); else cur.add(d);
    f.visitDays = [...cur].sort((a, b) => a - b);
  }

  reload(): void {
    this.first.set(0);
    this.closeDetail();
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.closeDetail();
    this.load();
  }

  private load(): void {
    this.api.list(this.filters, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  private closeDetail(): void {
    this.openId.set(null);
    this.pharmacies.set([]);
    this.history.set([]);
    this.options.set([]);
    this.formError.set(null);
  }

  toggle(d: Doctor): void {
    if (this.openId() === d.id) return this.closeDetail();
    this.closeDetail();
    this.openId.set(d.id);
    this.repId = d.repId ?? '';
    this.reason = '';
    this.pharmacySearch = '';
    this.refreshDetail(d.id);
  }

  private refreshDetail(id: string): void {
    this.api.pharmacies(id).subscribe({ next: (p) => { if (this.openId() === id) this.pharmacies.set(p); }, error: () => undefined });
    if (this.canManage) this.api.history(id).subscribe({ next: (h) => { if (this.openId() === id) this.history.set(h); }, error: () => undefined });
  }

  findPharmacies(): void {
    this.api.searchPharmacies(this.pharmacySearch).subscribe({
      next: (o) => { const linked = new Set(this.pharmacies().map((p) => p.pharmacyId)); this.options.set(o.filter((x) => !linked.has(x.id))); },
      error: (e: unknown) => this.fail(e),
    });
  }

  link(d: Doctor, o: PharmacyOption): void {
    this.api.link(d.id, o.id).subscribe({
      next: (p) => { this.pharmacies.set(p); this.options.update((l) => l.filter((x) => x.id !== o.id)); this.bump(d.id, p.length); },
      error: (e: unknown) => this.fail(e),
    });
  }

  unlink(d: Doctor, p: LinkedPharmacy): void {
    this.api.unlink(d.id, p.pharmacyId).subscribe({ next: (l) => { this.pharmacies.set(l); this.bump(d.id, l.length); }, error: (e: unknown) => this.fail(e) });
  }

  private bump(id: string, count: number): void {
    this.items.update((l) => l.map((x) => (x.id === id ? { ...x, pharmacyCount: count } : x)));
  }

  assign(d: Doctor): void {
    const bad = validateAssign(this.reason);
    this.formError.set(bad);
    if (bad || this.busy()) return;
    this.busy.set(true);
    this.api.assign(d.id, this.repId || null, this.reason).subscribe({
      next: (u) => {
        this.busy.set(false);
        this.items.update((l) => l.map((x) => (x.id === u.id ? u : x)));
        this.reason = '';
        this.notice.set({ severity: 'success', text: this.i18n.t(this.repId ? 'doctors.assignedOk' : 'doctors.unassignedOk') });
        this.refreshDetail(d.id);
      },
      error: (e: unknown) => this.fail(e),
    });
  }

  openForm(d: Doctor | null): void {
    this.editing.set(d?.id ?? null);
    this.form.set(d ? toInput(d) : emptyInput());
    this.formError.set(null);
    this.serverError.set(null);
  }

  closeForm(): void {
    this.form.set(null);
    this.editing.set(null);
  }

  save(): void {
    const f = this.form();
    if (!f || this.busy()) return;
    const clean = cleanInput(f);
    const bad = validateDoctor(clean);
    this.formError.set(bad);
    this.serverError.set(null);
    if (bad) return;
    this.busy.set(true);
    const id = this.editing();
    (id ? this.api.update(id, clean) : this.api.create(clean)).subscribe({
      next: () => {
        this.busy.set(false);
        this.closeForm();
        this.notice.set({ severity: 'success', text: this.i18n.t(id ? 'doctors.savedOk' : 'doctors.addedOk') });
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.serverError.set(apiMessage(e) ?? this.i18n.t('orders.err.failed'));
      },
    });
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.notice.set({ severity: 'error', text: apiMessage(e) ?? this.i18n.t('orders.err.failed') });
  }
}
