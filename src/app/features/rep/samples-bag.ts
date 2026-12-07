import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { RepApi, SampleBalance, SampleMovement, serverMessage } from '../../core/rep/rep.api';

/** The rep's sample bag as the server counts it, the last movements, and handing units back. */
@Component({
  selector: 'app-rep-samples',
  imports: [DatePipe, FormsModule, Button, Message, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'rep.samples.title' | t }}</h1><p class="muted">{{ 'rep.samples.subtitle' | t }}</p></div></header>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    <section class="rp-panel">
      @for (b of bag(); track b.productId) {
        <div class="rp-line" data-testid="balance">
          <strong>{{ name(b) }}</strong><bdi class="muted" dir="ltr">{{ b.code }}</bdi><span class="rp-end"></span>
          <bdi dir="ltr" data-testid="units">{{ b.units }}</bdi>
        </div>
      } @empty { <p class="muted" data-testid="empty">{{ 'rep.samples.empty' | t }}</p> }
    </section>

    @if (bag().length > 0) {
      <section class="rp-panel">
        <h2>{{ 'rep.samples.return' | t }}</h2>
        <div class="rp-row">
          <select [(ngModel)]="productId" data-testid="return-product">
            <option value="">—</option>
            @for (b of bag(); track b.productId) { <option [value]="b.productId">{{ name(b) }}</option> }
          </select>
          <input type="number" min="1" step="1" dir="ltr" [(ngModel)]="units" [attr.aria-label]="'rep.samples.units' | t" data-testid="return-units" />
          <input [(ngModel)]="note" maxlength="500" [placeholder]="'rep.samples.note' | t" />
          <p-button size="small" [label]="'rep.samples.return' | t" [disabled]="busy() || !valid()" (onClick)="giveBack()" data-testid="return" />
        </div>
      </section>
    }

    <section class="rp-panel">
      <h2>{{ 'rep.samples.movements' | t }}</h2>
      @for (m of movements(); track m.id) {
        <div class="rp-line" data-testid="movement">
          <bdi dir="ltr">{{ m.createdAt | date: 'short' }}</bdi><span>{{ 'rep.movement.' + m.type | t }}</span><bdi dir="ltr">{{ m.productCode }}</bdi>
          <span class="rp-end"></span><bdi dir="ltr">{{ m.units > 0 ? '+' + m.units : m.units }}</bdi>
        </div>
      } @empty { <p class="muted">{{ 'rep.samples.noMovements' | t }}</p> }
    </section>
  `,
})
export class RepSamples implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
  protected readonly bag = signal<SampleBalance[]>([]);
  protected readonly movements = signal<SampleMovement[]>([]);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected productId = '';
  protected units: number | null = null;
  protected note = '';

  ngOnInit(): void { this.load(); }
  protected name(b: SampleBalance): string { return this.i18n.lang() === 'ar' ? b.nameAr : b.nameEn; }

  protected valid(): boolean {
    const held = this.bag().find((b) => b.productId === this.productId)?.units ?? 0;
    return this.units !== null && Number.isInteger(this.units) && this.units > 0 && this.units <= held;
  }

  giveBack(): void {
    if (!this.valid()) return;
    this.busy.set(true);
    this.api.returnSamples(this.productId, this.units!, this.note).subscribe({
      next: () => {
        this.busy.set(false);
        this.productId = '';
        this.units = null;
        this.note = '';
        this.notice.set({ severity: 'success', text: this.i18n.t('rep.samples.returned') });
        this.load();
      },
      error: (e) => { this.busy.set(false); this.notice.set({ severity: 'error', text: serverMessage(e, this.i18n.t('orders.err.failed')) }); },
    });
  }

  private load(): void {
    const error = () => this.notice.set({ severity: 'error', text: this.i18n.t('orders.err.failed') });
    this.api.samples().subscribe({ next: (b) => this.bag.set(b.filter((x) => x.units > 0)), error });
    this.api.sampleMovements().subscribe({ next: (p) => this.movements.set(p.items), error });
  }
}
