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
  template: `
    <header class="page-head">
      <div><h1>{{ 'doctors.title' | t }}</h1><p class="muted">{{ 'doctors.subtitle' | t }}</p></div>
      @if (canManage) { <p-button icon="pi pi-plus" [label]="'doctors.add' | t" (onClick)="openForm(null)" data-testid="add" /> }
    </header>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

    <div class="filters">
      <input pInputText [(ngModel)]="filters.search" (keydown.enter)="reload()" [placeholder]="'doctors.search' | t" data-testid="search" />
      <select [(ngModel)]="filters.areaId" (ngModelChange)="reload()" data-testid="f-area"><option value="">{{ 'doctors.anyArea' | t }}</option>@for (a of areas(); track a.id) { <option [value]="a.id">{{ name(a) }}</option> }</select>
      <select [(ngModel)]="filters.specialtyId" (ngModelChange)="reload()" data-testid="f-specialty"><option value="">{{ 'doctors.anySpecialty' | t }}</option>@for (s of specialties(); track s.id) { <option [value]="s.id">{{ name(s) }}</option> }</select>
      <select [(ngModel)]="filters.classId" (ngModelChange)="reload()" data-testid="f-class"><option value="">{{ 'doctors.anyClass' | t }}</option>@for (c of classes(); track c.id) { <option [value]="c.id">{{ name(c) }}</option> }</select>
      @if (canManage) {
        <select [(ngModel)]="filters.repId" (ngModelChange)="reload()" data-testid="f-rep"><option value="">{{ 'doctors.anyRep' | t }}</option>@for (r of reps(); track r.id) { <option [value]="r.id">{{ r.fullName }}</option> }</select>
        <label class="check"><p-checkbox inputId="un" [binary]="true" [(ngModel)]="filters.unassigned" (ngModelChange)="reload()" data-testid="f-unassigned" /> {{ 'doctors.unassigned' | t }}</label>
        <label class="check"><p-checkbox inputId="inact" [binary]="true" [(ngModel)]="filters.includeInactive" (ngModelChange)="reload()" data-testid="f-inactive" /> {{ 'doctors.inactive' | t }}</label>
      }
      <p-button severity="secondary" [text]="true" [label]="'stock.searchBtn' | t" (onClick)="reload()" />
    </div>

    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'doctors.empty' | t }}</p> }

    <ul class="list">
      @for (d of items(); track d.id) {
        <li class="doc" data-testid="doctor">
          <div class="row">
            <strong data-testid="name">{{ d.title ? d.title + ' ' : '' }}{{ d.fullName }}</strong>
            @if (d.code) { <span class="muted ltr">{{ d.code }}</span> }
            <span class="muted">{{ lookup(specialties(), d.specialtyId) }}</span>
            @if (lookup(classes(), d.classId); as c) { <p-tag severity="info" [value]="c" data-testid="class" /> }
            @if (!d.active) { <p-tag severity="secondary" [value]="'doctors.inactiveTag' | t" data-testid="inactive-tag" /> }
            <span class="end" data-testid="rep">{{ d.repName ?? ('doctors.noRep' | t) }}</span>
            <p-button severity="secondary" [text]="true" [label]="(openId() === d.id ? 'orders.hide' : 'orders.details') | t" (onClick)="toggle(d)" data-testid="toggle" />
          </div>

          @if (openId() === d.id) {
            <section class="detail" data-testid="detail">
              <p class="small">
                {{ lookup(areas(), d.areaId) }} @if (d.phone) { · <span class="ltr">{{ d.phone }}</span> } @if (d.clinicAddress) { · {{ d.clinicAddress }} }
                @if (d.isPrescriber) { · {{ 'doctors.prescriber' | t }} } @if (d.patientsPerWeek !== null) { · {{ d.patientsPerWeek }} {{ 'doctors.patientsShort' | t }} }
              </p>
              <p class="small" data-testid="window">
                {{ 'doctors.visitWindow' | t }}:
                @if (d.visitFrom) { <span class="ltr">{{ d.visitFrom }}-{{ d.visitTo }}</span> } @else { {{ 'doctors.anyTime' | t }} }
                @if (d.visitDays) { · {{ dayNames(d.visitDays) }} }
              </p>
              @if (canManage) { <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-pencil" [label]="'doctors.edit' | t" (onClick)="openForm(d)" data-testid="edit" /> }

              <h3>{{ 'doctors.pharmacies' | t }}</h3>
              @if (pharmacies().length === 0) { <p class="muted" data-testid="no-pharmacies">{{ 'doctors.noPharmacies' | t }}</p> }
              <ul class="plain" data-testid="pharmacies">
                @for (p of pharmacies(); track p.pharmacyId) {
                  <li class="row" data-testid="pharmacy"><span class="ltr">{{ p.systemCode }}</span> {{ p.name }}
                    @if (!p.appRegistered) { <span class="muted">({{ 'doctors.notRegistered' | t }})</span> }
                    @if (canManage) { <p-button size="small" severity="danger" [text]="true" icon="pi pi-times" [label]="'doctors.unlink' | t" (onClick)="unlink(d, p)" data-testid="unlink" /> }
                  </li>
                }
              </ul>
              @if (canManage) {
                <div class="row">
                  <input pInputText [(ngModel)]="pharmacySearch" (keydown.enter)="findPharmacies()" [placeholder]="'doctors.findPharmacy' | t" data-testid="pharmacy-search" />
                  <p-button size="small" severity="secondary" [label]="'stock.searchBtn' | t" (onClick)="findPharmacies()" data-testid="pharmacy-find" />
                </div>
                @for (o of options(); track o.id) {
                  <div class="row" data-testid="option"><span class="ltr">{{ o.systemCode }}</span> {{ o.name }}
                    <p-button size="small" [text]="true" icon="pi pi-link" [label]="'doctors.link' | t" (onClick)="link(d, o)" data-testid="link" /></div>
                }

                <h3>{{ 'doctors.assignment' | t }}</h3>
                <div class="row">
                  <select [(ngModel)]="repId" data-testid="rep-select"><option value="">{{ 'doctors.noRep' | t }}</option>@for (r of reps(); track r.id) { <option [value]="r.id">{{ r.fullName }}</option> }</select>
                  <input pInputText [(ngModel)]="reason" [maxlength]="maxReason" [placeholder]="'doctors.reason' | t" data-testid="reason" />
                  <p-button [label]="'doctors.assign' | t" [disabled]="busy() || repId === (d.repId ?? '')" (onClick)="assign(d)" data-testid="assign" />
                </div>
                @if (formError(); as e) { <small class="err" data-testid="assign-error">{{ e | t }}</small> }
                <ul class="plain" data-testid="history">
                  @for (h of history(); track h.id) {
                    <li data-testid="history-item">{{ h.repName }} · <span class="ltr">{{ h.assignedAt | date: 'short' }}</span>
                      @if (h.endedAt) { → <span class="ltr">{{ h.endedAt | date: 'short' }}</span> } @else { <p-tag severity="success" [value]="'doctors.current' | t" /> }
                      @if (h.reason) { · <span class="muted">{{ h.reason }}</span> }</li>
                  }
                </ul>
              }
            </section>
          }
        </li>
      }
    </ul>
    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />

    <p-dialog [visible]="form() !== null" (visibleChange)="$event ? null : closeForm()" [modal]="true" [style]="{ width: '40rem', maxWidth: '95vw' }" [header]="(editing() ? 'doctors.edit' : 'doctors.add') | t">
      @if (form(); as f) {
        <form class="form" (ngSubmit)="save()" novalidate data-testid="doctor-form">
          <label for="fn">{{ 'doctors.fullName' | t }}</label><input pInputText id="fn" name="fn" [(ngModel)]="f.fullName" [fluid]="true" data-testid="f-name" />
          <div class="two">
            <div><label for="ti">{{ 'doctors.titleField' | t }}</label><input pInputText id="ti" name="ti" [ngModel]="f.title ?? ''" (ngModelChange)="f.title = $event" [fluid]="true" /></div>
            <div><label for="co">{{ 'doctors.code' | t }}</label><input pInputText id="co" name="co" class="ltr" [ngModel]="f.code ?? ''" (ngModelChange)="f.code = $event" [fluid]="true" data-testid="f-code" /></div>
          </div>
          <div class="two">
            <div><label for="sp">{{ 'doctors.specialty' | t }}</label><select id="sp" name="sp" [ngModel]="f.specialtyId ?? ''" (ngModelChange)="f.specialtyId = $event || null" data-testid="f-spec"><option value=""></option>@for (s of specialties(); track s.id) { <option [value]="s.id">{{ name(s) }}</option> }</select></div>
            <div><label for="cl">{{ 'doctors.class' | t }}</label><select id="cl" name="cl" [ngModel]="f.classId ?? ''" (ngModelChange)="f.classId = $event || null"><option value=""></option>@for (c of classes(); track c.id) { <option [value]="c.id">{{ name(c) }}</option> }</select></div>
          </div>
          <label for="ar">{{ 'doctors.area' | t }}</label><select id="ar" name="ar" [ngModel]="f.areaId ?? ''" (ngModelChange)="f.areaId = $event || null"><option value=""></option>@for (a of areas(); track a.id) { <option [value]="a.id">{{ name(a) }}</option> }</select>
          <div class="two">
            <div><label for="ph">{{ 'doctors.phone' | t }}</label><input pInputText id="ph" name="ph" class="ltr" [ngModel]="f.phone ?? ''" (ngModelChange)="f.phone = $event" [fluid]="true" /></div>
            <div><label for="pw">{{ 'doctors.patients' | t }}</label><p-inputnumber inputId="pw" name="pw" [ngModel]="f.patientsPerWeek" (ngModelChange)="f.patientsPerWeek = $event" [min]="0" [useGrouping]="false" [showButtons]="false" [fluid]="true" data-testid="f-patients" /></div>
          </div>
          <label for="ad">{{ 'doctors.clinicAddress' | t }}</label><input pInputText id="ad" name="ad" [ngModel]="f.clinicAddress ?? ''" (ngModelChange)="f.clinicAddress = $event" [fluid]="true" />
          <div class="two">
            <div><label for="la">{{ 'doctors.latitude' | t }}</label><p-inputnumber inputId="la" name="la" [ngModel]="f.latitude" (ngModelChange)="f.latitude = $event" [minFractionDigits]="0" [maxFractionDigits]="6" [useGrouping]="false" [showButtons]="false" [fluid]="true" /></div>
            <div><label for="lo">{{ 'doctors.longitude' | t }}</label><p-inputnumber inputId="lo" name="lo" [ngModel]="f.longitude" (ngModelChange)="f.longitude = $event" [minFractionDigits]="0" [maxFractionDigits]="6" [useGrouping]="false" [showButtons]="false" [fluid]="true" /></div>
          </div>
          <fieldset><legend>{{ 'doctors.visitWindow' | t }}</legend>
            <div class="row">
              @for (d of weekdays; track d) { <label class="check"><input type="checkbox" [name]="'day' + d" [checked]="hasDay(f, d)" (change)="toggleDay(f, d)" [attr.data-testid]="'day-' + d" /> {{ dayName(d) }}</label> }
            </div>
            <div class="two">
              <div><label for="vf">{{ 'doctors.from' | t }}</label><input pInputText id="vf" name="vf" type="time" class="ltr" [ngModel]="f.visitFrom ?? ''" (ngModelChange)="f.visitFrom = $event" [fluid]="true" data-testid="f-from" /></div>
              <div><label for="vt">{{ 'doctors.to' | t }}</label><input pInputText id="vt" name="vt" type="time" class="ltr" [ngModel]="f.visitTo ?? ''" (ngModelChange)="f.visitTo = $event" [fluid]="true" data-testid="f-to" /></div>
            </div>
          </fieldset>
          <label class="check"><p-checkbox inputId="pr" name="pr" [binary]="true" [(ngModel)]="f.isPrescriber" /> {{ 'doctors.prescriber' | t }}</label>
          @if (editing()) { <label class="check"><p-checkbox inputId="ac" name="ac" [binary]="true" [(ngModel)]="f.active" data-testid="f-active" /> {{ 'doctors.activeField' | t }}</label> }
          @if (formError(); as e) { <small class="err" data-testid="form-error">{{ e | t }}</small> }
          @if (serverError(); as e) { <small class="err" data-testid="server-error">{{ e }}</small> }
          <div class="row">
            <p-button type="submit" [label]="'common.save' | t" [disabled]="busy()" data-testid="f-save" />
            <p-button type="button" severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="closeForm()" />
          </div>
        </form>
      }
    </p-dialog>
  `,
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
