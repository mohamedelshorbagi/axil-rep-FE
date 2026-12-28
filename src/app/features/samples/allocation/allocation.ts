import { Icon } from '../../../shared/icon/icon';
import { Columns } from '../../../shared/columns/columns';
import { ErrorState, Skeleton } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Allocation, AllocationRep, DistrictApi, SampleProduct, changedRows, parseUnits } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { InitialsPipe } from '../../../shared/initials.pipe';

const thisMonth = (): string => new Date().toISOString().slice(0, 7);

/** Units per rep and product for a month. Batch and expiry come from the warehouse receipt; the server refuses more than the warehouse holds. */
@Component({
  selector: 'app-sample-allocation',
  imports: [InitialsPipe, FormsModule, Button, Message, TPipe, ErrorState, Skeleton, Columns, Icon],
  templateUrl: './allocation.html',
  styleUrl: './allocation.scss',
})
export class SampleAllocation implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly month = signal(thisMonth());
  protected readonly title = computed(() => this.i18n.t('district.alloc.titleOf').replace('{month}', new Intl.DateTimeFormat(this.i18n.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long' }).format(new Date(`${this.month()}-01T00:00:00`))));
  protected readonly alloc = signal<Allocation | null>(null);
  /** What the manager typed, by rep and product, as text so a half-typed value can be shown as wrong. */
  protected readonly cells = signal<Record<string, Record<string, string>>>({});
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  /** Typed values that are valid whole numbers; anything else is left out here and flagged by `invalid`. */
  private readonly numbers = computed(() => {
    const out: Record<string, Record<string, number>> = {};
    for (const [rep, byProduct] of Object.entries(this.cells())) for (const [p, text] of Object.entries(byProduct)) { const n = parseUnits(text); if (n !== null) (out[rep] ??= {})[p] = n; }
    return out;
  });
  protected readonly invalid = computed(() => Object.values(this.cells()).some((b) => Object.values(b).some((t) => parseUnits(t) === null)));
  protected readonly changes = computed(() => { const a = this.alloc(); return a ? changedRows(a, this.numbers()) : []; });
  protected readonly canSave = computed(() => !this.busy() && !this.invalid() && this.changes().length > 0 && this.over().length === 0);

  /** Products whose typed total is more than the warehouse holds. */
  protected readonly over = computed(() => {
    const a = this.alloc();
    return a ? a.products.filter((p) => this.colTotal(p) > this.available(p)).map((p) => p.id) : [];
  });

  ngOnInit(): void { this.load(); }

  setMonth(m: string): void { if (/^\d{4}-\d{2}$/.test(m)) { this.month.set(m); this.load(); } }

  load(): void {
    this.loadFailed.set(false);
    this.api.allocation(this.month()).subscribe({
      next: (a) => { this.alloc.set(a); this.cells.set({}); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  /** The number shown in a cell: what was typed, otherwise what is saved. */
  protected cell(r: AllocationRep, p: SampleProduct): string { return this.cells()[r.repId]?.[p.id] ?? String(r.units[p.id] ?? 0); }
  protected value(r: AllocationRep, p: SampleProduct): number { return this.numbers()[r.repId]?.[p.id] ?? r.units[p.id] ?? 0; }
  protected setCell(r: AllocationRep, p: SampleProduct, text: string): void {
    this.cells.update((c) => ({ ...c, [r.repId]: { ...(c[r.repId] ?? {}), [p.id]: text } }));
  }
  protected bad(r: AllocationRep, p: SampleProduct): boolean { const t = this.cells()[r.repId]?.[p.id]; return t !== undefined && parseUnits(t) === null; }
  protected rowTotal(r: AllocationRep): number { return (this.alloc()?.products ?? []).reduce((s, p) => s + this.value(r, p), 0); }
  protected colTotal(p: SampleProduct): number { return (this.alloc()?.reps ?? []).reduce((s, r) => s + this.value(r, p), 0); }
  protected available(p: SampleProduct): number { return this.alloc()?.batches.find((b) => b.productId === p.id)?.available ?? 0; }
  protected isOver(p: SampleProduct): boolean { return this.over().includes(p.id); }
  protected productName(id: string): string { return this.alloc()?.products.find((p) => p.id === id)?.name ?? id; }

  save(): void {
    if (!this.canSave()) return;
    this.busy.set(true); this.notice.set(null);
    this.api.saveAllocation(this.month(), this.changes()).subscribe({
      next: (a) => { this.busy.set(false); this.alloc.set(a); this.cells.set({}); this.notice.set({ severity: 'success', text: this.i18n.t('district.alloc.saved') }); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') });
      },
    });
  }
}
