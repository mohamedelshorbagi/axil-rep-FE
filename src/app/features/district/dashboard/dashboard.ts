import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { DashboardRep, DistrictApi, DistrictDashboard, forecast, forecastShare, laggingLine, pct, shareTone, syncStale } from '../../../core/district/district.api';

const thisMonth = (): string => new Date().toISOString().slice(0, 7);

/** The district manager's home: how the reps are doing against plan, coverage, samples and sales targets for one month. */
@Component({
  selector: 'app-district-home',
  imports: [FormsModule, RouterLink, Message, Tag, TPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class DistrictHome implements OnInit {
  private readonly api = inject(DistrictApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly month = signal(thisMonth());
  protected readonly data = signal<DistrictDashboard | null>(null);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly adherence = computed(() => { const d = this.data(); return d ? pct(d.adherence.done, d.adherence.planned) : null; });
  protected readonly coverage = computed(() => { const d = this.data(); return d ? pct(d.coverage.covered, d.coverage.total) : null; });
  protected readonly offShare = computed(() => { const d = this.data(); return d ? pct(d.offSchedule.count, d.adherence.done) : null; });
  protected readonly adherenceDelta = computed(() => { const d = this.data(); const a = this.adherence(); return d && a !== null && d.adherence.previousPct !== null ? a - d.adherence.previousPct : null; });
  protected readonly lagging = computed(() => { const d = this.data(); return d ? laggingLine(d) : null; });
  protected readonly dayMax = computed(() => Math.max(1, ...(this.data()?.visitsPerDay.flatMap((x) => [x.planned, x.done]) ?? [1])));

  /** Sales lines with the forecast at the current daily rate, widths relative to the longest bar. */
  protected readonly lines = computed(() => {
    const d = this.data();
    if (!d) return [];
    const rows = d.sales.lines.map((l) => {
      const fc = forecast(l.actual, d.sales.elapsedDays, d.sales.periodDays);
      const share = forecastShare(l.actual, l.target, d.sales.elapsedDays, d.sales.periodDays);
      return { ...l, forecast: fc, share, tone: shareTone(share) };
    });
    const max = Math.max(1, ...rows.flatMap((r) => [r.forecast, r.target])) * 1.06;
    return rows.map((r) => ({ ...r, actualW: (r.actual / max) * 100, forecastW: (r.forecast / max) * 100, targetW: (r.target / max) * 100 }));
  });
  protected readonly totals = computed(() => {
    const l = this.lines();
    const actual = l.reduce((a, x) => a + x.actual, 0), target = l.reduce((a, x) => a + x.target, 0), fc = l.reduce((a, x) => a + x.forecast, 0);
    return { actual, target, forecast: fc, share: target > 0 ? fc / target : null };
  });

  /** Lowest adherence first, so the reps who need a call are at the top. */
  protected readonly reps = computed(() => [...(this.data()?.reps ?? [])].sort((a, b) => this.ratio(a) - this.ratio(b)));

  ngOnInit(): void { this.load(); }

  setMonth(m: string): void { if (/^\d{4}-\d{2}$/.test(m)) { this.month.set(m); this.load(); } }

  load(): void {
    this.loadFailed.set(false);
    this.api.dashboard(this.month()).subscribe({
      next: (d) => { this.data.set(d); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  protected ratio(r: DashboardRep): number { return r.planned > 0 ? r.done / r.planned : 1; }
  protected repPct(r: DashboardRep): number | null { return pct(r.done, r.planned); }
  protected covPct(r: DashboardRep): number | null { return pct(r.covered, r.doctors); }
  protected stale(r: DashboardRep): boolean { return syncStale(r.lastSync); }
  protected classPct(c: { covered: number; total: number }): number { return pct(c.covered, c.total) ?? 0; }
  protected sev(tone: string): 'success' | 'warn' | 'danger' | 'secondary' { return tone === 'ok' ? 'success' : tone === 'warn' ? 'warn' : tone === 'bad' ? 'danger' : 'secondary'; }
  protected bar(v: number): number { return (v / this.dayMax()) * 100; }
  protected pctText(v: number | null): string { return v === null ? '–' : `${v}%`; }
  protected money(v: number): string { return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB', { maximumFractionDigits: 0 }).format(v); }
  protected when(iso: string | null): string {
    return iso ? new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '–';
  }
  protected dayLabel(iso: string): string { return String(Number(iso.slice(8, 10))); }
}
