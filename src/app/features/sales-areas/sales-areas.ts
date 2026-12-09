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
  templateUrl: './sales-areas.html',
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
