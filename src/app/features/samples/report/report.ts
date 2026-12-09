import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { DistrictApi, SamplesReport } from '../../../core/district/district.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';

const today = (): string => new Date().toISOString().slice(0, 10);
const monthStart = (): string => `${today().slice(0, 7)}-01`;

/** Units handed out in a period, by product and by rep. Every handout is signed by the doctor, so the report counts signed handouts only. */
@Component({
  selector: 'app-samples-report',
  imports: [FormsModule, Button, Message, TPipe],
  templateUrl: './report.html',
  styleUrl: './report.scss',
})
export class SamplesReportPage implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected from = monthStart();
  protected to = today();
  protected readonly data = signal<SamplesReport | null>(null);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly rangeError = signal(false);

  protected readonly max = computed(() => Math.max(1, ...(this.data()?.byProduct.map((p) => p.units) ?? [1])));
  /** The most handed-out product, shown as the page's headline. */
  protected readonly top = computed(() => [...(this.data()?.byProduct ?? [])].sort((a, b) => b.units - a.units)[0] ?? null);
  protected readonly totalUnits = computed(() => this.data()?.byProduct.reduce((a, p) => a + p.units, 0) ?? 0);

  ngOnInit(): void { this.load(); }

  load(): void {
    this.rangeError.set(!this.from || !this.to || this.from > this.to);
    if (this.rangeError()) return;
    this.loadFailed.set(false);
    this.api.samplesReport(this.from, this.to).subscribe({
      next: (d) => { this.data.set(d); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  protected width(units: number): number { return (units / this.max()) * 100; }
  protected number(v: number): string { return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB').format(v); }
}
