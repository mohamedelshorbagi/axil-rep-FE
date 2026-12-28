import { EmptyState } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { RepApi, SampleBalance, SampleMovement, serverMessage } from '../../../core/rep/rep.api';

/** The rep's sample bag as the server counts it, the last movements, and handing units back. */
@Component({
  selector: 'app-rep-samples',
  imports: [DatePipe, FormsModule, Button, Message, TPipe, EmptyState],
  templateUrl: './samples-bag.html',
})
export class RepSamples implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
  protected readonly bag = signal<SampleBalance[]>([]);
  protected readonly movements = signal<SampleMovement[]>([]);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly total = computed(() => this.bag().reduce((n, b) => n + b.units, 0));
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
