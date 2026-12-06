import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { AdminApi, MasterItem } from '../../core/admin/admin.api';
import { DoctorsApi, RepOption } from '../../core/doctors/doctors.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';

/** The areas each medical rep covers. */
@Component({
  selector: 'app-territories',
  imports: [FormsModule, Button, Message, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'territories.title' | t }}</h1><p class="muted">{{ 'territories.subtitle' | t }}</p></div></header>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    <div class="row">
      <label for="rep">{{ 'doctors.assignment' | t }}</label>
      <select id="rep" [ngModel]="repId()" (ngModelChange)="pick($event)" data-testid="rep">
        <option value="">{{ 'territories.pickRep' | t }}</option>
        @for (r of reps(); track r.id) { <option [value]="r.id">{{ r.fullName }}</option> }
      </select>
    </div>
    @if (repId()) {
      <ul class="areas" data-testid="areas">
        @for (a of areas(); track a.id) {
          <li><label class="check"><input type="checkbox" [checked]="chosen().has(a.id)" (change)="toggle(a.id)" data-testid="area" /> {{ lang() === 'ar' ? a.nameAr : a.nameEn }}</label></li>
        }
      </ul>
      <p-button [label]="'common.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save" />
    }
  `,
  styles: `
    .row { display: flex; gap: 0.6rem; align-items: center; margin-bottom: 0.75rem; }
    .areas { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.4rem; }
    .check { display: inline-flex; gap: 0.4rem; align-items: center; }
  `,
})
export class Territories implements OnInit {
  private readonly api = inject(DoctorsApi);
  private readonly admin = inject(AdminApi);
  private readonly i18n = inject(I18nService);

  protected readonly lang = this.i18n.lang;
  protected readonly reps = signal<RepOption[]>([]);
  protected readonly areas = signal<MasterItem[]>([]);
  protected readonly repId = signal('');
  protected readonly chosen = signal<Set<string>>(new Set());
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  ngOnInit(): void {
    this.api.reps().subscribe({ next: (r) => this.reps.set(r), error: () => this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') }) });
    this.admin.listMaster('areas', false).subscribe({ next: (r) => this.areas.set(r.filter((x) => x.active)), error: () => undefined });
  }

  pick(id: string): void {
    this.repId.set(id);
    this.chosen.set(new Set());
    this.notice.set(null);
    if (id) this.api.repAreas(id).subscribe({ next: (a) => { if (this.repId() === id) this.chosen.set(new Set(a)); }, error: () => undefined });
  }

  toggle(areaId: string): void {
    this.chosen.update((s) => { const n = new Set(s); if (n.has(areaId)) n.delete(areaId); else n.add(areaId); return n; });
  }

  save(): void {
    const id = this.repId();
    if (!id || this.busy()) return;
    this.busy.set(true);
    this.api.setRepAreas(id, [...this.chosen()]).subscribe({
      next: (a) => { this.busy.set(false); this.chosen.set(new Set(a)); this.notice.set({ severity: 'success', text: this.i18n.t('territories.savedOk') }); },
      error: (e: unknown) => {
        this.busy.set(false);
        const m = e instanceof HttpErrorResponse && [400, 403, 404].includes(e.status) ? (e.error as { error?: unknown } | null)?.error : null;
        this.notice.set({ severity: 'error', text: typeof m === 'string' ? m : this.i18n.t('orders.err.failed') });
      },
    });
  }
}
