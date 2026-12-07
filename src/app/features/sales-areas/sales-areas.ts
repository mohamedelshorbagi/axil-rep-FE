import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  AssignmentFilters, PharmacyAssignment, SalesArea, SalesAreaInput, SalesAreasApi, SalesStaff, bulkSteps, validateArea,
} from '../../core/sales-areas/sales-areas.api';

const PAGE_SIZE = 20;

/** Sales areas, and the tele sales and sales rep who serve each pharmacy. Several pharmacies can be moved at once. */
@Component({
  selector: 'app-sales-areas',
  imports: [FormsModule, Button, InputText, Message, Paginator, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'salesAreas.title' | t }}</h1><p class="muted">{{ 'salesAreas.subtitle' | t }}</p></div></header>
    <div class="bar">
      <p-button size="small" [severity]="tab() === 'pharmacies' ? 'primary' : 'secondary'" [outlined]="tab() !== 'pharmacies'" [label]="'salesAreas.pharmacies' | t" (onClick)="tab.set('pharmacies')" data-testid="tab-pharmacies" />
      <p-button size="small" [severity]="tab() === 'areas' ? 'primary' : 'secondary'" [outlined]="tab() !== 'areas'" [label]="'salesAreas.areas' | t" (onClick)="tab.set('areas')" data-testid="tab-areas" />
    </div>
    @if (message(); as m) { <p-message [severity]="m.ok ? 'success' : 'error'" data-testid="message">{{ m.key | t }} {{ m.detail }}</p-message> }

    @if (tab() === 'areas') {
      <div class="bar">
        <input pInputText [ngModel]="areaSearch()" (ngModelChange)="areaSearch.set($event)" [placeholder]="'salesAreas.searchArea' | t" data-testid="area-search" />
        <p-button size="small" [label]="'salesAreas.add' | t" (onClick)="edit(null)" data-testid="add-area" />
      </div>
      @if (form(); as f) {
        <div class="panel" data-testid="area-form">
          <label>{{ 'salesAreas.code' | t }} <input pInputText dir="ltr" [(ngModel)]="f.code" maxlength="40" /></label>
          <label>{{ 'salesAreas.nameEn' | t }} <input pInputText dir="ltr" [(ngModel)]="f.nameEn" maxlength="200" /></label>
          <label>{{ 'salesAreas.nameAr' | t }} <input pInputText dir="rtl" [(ngModel)]="f.nameAr" maxlength="200" /></label>
          <label class="check"><input type="checkbox" [(ngModel)]="f.active" /> {{ 'salesAreas.active' | t }}</label>
          @if (formError()) { <small class="bad" data-testid="form-error">{{ formError()! | t }}</small> }
          <p-button size="small" [label]="'salesAreas.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save-area" />
          <p-button size="small" severity="secondary" variant="text" [label]="'salesAreas.close' | t" (onClick)="form.set(null)" />
        </div>
      }
      <div class="scroll">
        <table class="tbl">
          <thead><tr><th>{{ 'salesAreas.code' | t }}</th><th>{{ 'salesAreas.name' | t }}</th><th class="r">{{ 'salesAreas.count' | t }}</th><th></th></tr></thead>
          <tbody>
            @for (a of shownAreas(); track a.id) {
              <tr data-testid="area" [class.off]="!a.active">
                <td><bdi dir="ltr">{{ a.code }}</bdi></td><td>{{ name(a) }}</td><td class="r">{{ a.pharmacyCount }}</td>
                <td><p-button size="small" severity="secondary" variant="text" [label]="'salesAreas.edit' | t" (onClick)="edit(a)" data-testid="edit-area" /></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="bar">
        <input pInputText [(ngModel)]="filters.search" (keyup.enter)="reload()" [placeholder]="'salesAreas.searchPharmacy' | t" data-testid="search" />
        <select [(ngModel)]="filters.salesAreaId" (ngModelChange)="reload()" data-testid="f-area">
          <option value="">{{ 'salesAreas.anyArea' | t }}</option>@for (a of areas(); track a.id) { <option [value]="a.id">{{ name(a) }}</option> }
        </select>
        <label class="check"><input type="checkbox" [(ngModel)]="filters.unassigned" (ngModelChange)="reload()" /> {{ 'salesAreas.unassigned' | t }}</label>
        <p-button size="small" severity="secondary" [label]="'salesAreas.search' | t" (onClick)="reload()" />
      </div>
      <div class="panel" data-testid="bulk">
        <strong>{{ 'salesAreas.selected' | t }}: {{ selected().size }}</strong>
        <select [(ngModel)]="toArea"><option value="">{{ 'salesAreas.keepArea' | t }}</option>@for (a of activeAreas(); track a.id) { <option [value]="a.id">{{ name(a) }}</option> }</select>
        @if (canListStaff) {
        <select [(ngModel)]="toTele"><option value="">{{ 'salesAreas.keepTele' | t }}</option>@for (s of staff().teleSales; track s.id) { <option [value]="s.id">{{ s.fullName }}</option> }</select>
        <select [(ngModel)]="toRep"><option value="">{{ 'salesAreas.keepRep' | t }}</option>@for (s of staff().salesReps; track s.id) { <option [value]="s.id">{{ s.fullName }}</option> }</select>
        } @else { <small class="muted" data-testid="no-staff">{{ 'salesAreas.noStaff' | t }}</small> }
        <p-button size="small" [label]="'salesAreas.assign' | t" [disabled]="busy() || selected().size === 0 || !(toArea || toTele || toRep)" (onClick)="assign()" data-testid="assign" />
      </div>
      @if (loaded() && rows().length === 0) { <p class="muted" data-testid="empty">{{ 'salesAreas.empty' | t }}</p> }
      <div class="scroll">
        <table class="tbl">
          <thead><tr>
            <th><input type="checkbox" [checked]="allSelected()" (change)="toggleAll()" [attr.aria-label]="'salesAreas.selectAll' | t" data-testid="select-all" /></th>
            <th>{{ 'salesAreas.code' | t }}</th><th>{{ 'salesAreas.pharmacy' | t }}</th><th>{{ 'salesAreas.area' | t }}</th><th>{{ 'salesAreas.tele' | t }}</th><th>{{ 'salesAreas.rep' | t }}</th>
          </tr></thead>
          <tbody>
            @for (p of rows(); track p.id) {
              <tr data-testid="pharmacy">
                <td><input type="checkbox" [checked]="selected().has(p.id)" (change)="toggle(p.id)" [attr.aria-label]="p.name" /></td>
                <td><bdi dir="ltr">{{ p.systemCode }}</bdi></td><td>{{ p.name }}</td><td>{{ areaName(p.salesAreaId) }}</td><td>{{ p.teleSalesName ?? '—' }}</td><td>{{ p.salesRepName ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" />
    }
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-block-end: 0.75rem; }
    .panel { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.75rem 1rem; margin-block-end: 0.75rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 12px; background: var(--p-content-background, #fff); }
    .check { display: inline-flex; gap: 0.35rem; align-items: center; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.5rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .tbl .r { text-align: end; }
    .off { opacity: 0.55; }
    .bad { color: var(--p-red-600, #dc2626); }
  `,
})
export class SalesAreas implements OnInit {
  private readonly api = inject(SalesAreasApi);
  private readonly i18n = inject(I18nService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly canListStaff = inject(AuthService).hasPermission('users.manage');
  protected readonly tab = signal<'pharmacies' | 'areas'>('pharmacies');
  protected readonly areas = signal<SalesArea[]>([]);
  protected readonly areaSearch = signal('');
  protected readonly shownAreas = computed(() => {
    const s = this.areaSearch().trim().toLowerCase();
    return this.areas().filter((a) => !s || `${a.code} ${a.nameEn} ${a.nameAr}`.toLowerCase().includes(s));
  });
  protected readonly activeAreas = computed(() => this.areas().filter((a) => a.active));
  protected readonly staff = signal<SalesStaff>({ teleSales: [], salesReps: [] });
  protected readonly rows = signal<PharmacyAssignment[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly allSelected = computed(() => this.rows().length > 0 && this.rows().every((r) => this.selected().has(r.id)));
  readonly form = signal<SalesAreaInput | null>(null);
  readonly formError = signal<string | null>(null);
  protected readonly message = signal<{ ok: boolean; key: string; detail?: string } | null>(null);
  protected readonly busy = signal(false);
  private editingId: string | null = null;
  private request = 0;

  protected filters: AssignmentFilters = { search: '', salesAreaId: '', unassigned: false };
  toArea = '';
  toTele = '';
  protected toRep = '';

  ngOnInit(): void {
    this.loadAreas();
    if (this.canListStaff) this.api.staff().subscribe({ next: (r) => this.staff.set(r), error: () => this.fail() });
    this.load();
  }

  protected name(a: SalesArea): string {
    return this.i18n.lang() === 'ar' ? a.nameAr : a.nameEn;
  }

  protected areaName(id: string | null): string {
    const a = this.areas().find((x) => x.id === id);
    return a ? this.name(a) : '—';
  }

  edit(a: SalesArea | null): void {
    this.editingId = a?.id ?? null;
    this.formError.set(null);
    this.message.set(null);
    this.form.set(a ? { code: a.code, nameEn: a.nameEn, nameAr: a.nameAr, active: a.active } : { code: '', nameEn: '', nameAr: '', active: true });
  }

  save(): void {
    const f = this.form();
    if (!f || this.busy()) return;
    const problem = validateArea(f);
    this.formError.set(problem);
    if (problem) return;
    const body = { ...f, code: f.code.trim(), nameEn: f.nameEn.trim(), nameAr: f.nameAr.trim() };
    this.busy.set(true);
    (this.editingId ? this.api.update(this.editingId, body) : this.api.create(body)).subscribe({
      next: () => { this.busy.set(false); this.form.set(null); this.message.set({ ok: true, key: 'salesAreas.saved' }); this.loadAreas(); },
      error: (e: { status?: number }) => { this.busy.set(false); this.formError.set(e.status === 409 ? 'salesAreas.err.duplicate' : 'orders.err.failed'); },
    });
  }

  reload(): void {
    this.first.set(0);
    this.selected.set(new Set());
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.selected.set(new Set());
    this.load();
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.rows().map((r) => r.id)));
  }

  assign(): void {
    const steps = bulkSteps([...this.selected()], this.toArea, this.toTele, this.toRep);
    if (steps.length === 0 || this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    this.api.assign(steps).subscribe({
      next: ({ done, failed }) => {
        this.busy.set(false);
        this.toArea = this.toTele = this.toRep = '';
        this.selected.set(new Set());
        this.message.set(failed === 0 ? { ok: true, key: 'salesAreas.assigned' } : { ok: false, key: 'salesAreas.partial', detail: `${done}/${done + failed}` });
        this.loadAreas();
        this.load();
      },
    });
  }

  private fail(): void {
    this.message.set({ ok: false, key: 'orders.err.failed' });
  }

  private loadAreas(): void {
    this.api.areas().subscribe({ next: (r) => this.areas.set(r), error: () => this.fail() });
  }

  private load(): void {
    const mine = ++this.request;
    this.api.pharmacies(this.filters, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { if (mine === this.request) { this.rows.set(r.items); this.total.set(r.total); this.loaded.set(true); } },
      error: () => this.fail(),
    });
  }
}
