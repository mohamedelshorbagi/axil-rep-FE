import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Cell, downloadSheet } from '../../../core/files/spreadsheet';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import {
  DashboardRep, DistrictApi, DistrictDashboard, WaitingKind, WeekPlanRow, WeekPlanStatus, forecast, forecastShare, laggingLine, lowestDay, pct, previousMonth, quarterOf, shareTone,
  syncStale, weakestClass, weekCounts,
} from '../../../core/district/district.api';
import { Icon, IconName } from '../../../shared/icon/icon';

const thisMonth = (): string => new Date().toISOString().slice(0, 7);
const RING = 2 * Math.PI * 24;
const WEEK_ORDER: WeekPlanStatus[] = ['waiting', 'sent_back', 'not_sent', 'approved'];
const WAITING_ICON: Record<WaitingKind, IconName> = { plan: 'clipboard', expense: 'receipt', marketing: 'message', samples: 'box', joint: 'users' };

/** The district manager's home: how the reps are doing against plan, coverage, samples and the quarter's sales targets. */
@Component({
  selector: 'app-district-home',
  imports: [FormsModule, RouterLink, Icon, TPipe, EmptyState, ErrorState, Skeleton],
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

  protected readonly quarter = computed(() => quarterOf(this.month()));
  protected readonly monthName = computed(() => this.nameOf(this.month()));
  protected readonly prevName = computed(() => this.nameOf(previousMonth(this.month()), false));
  protected readonly adherence = computed(() => { const d = this.data(); return d ? pct(d.adherence.done, d.adherence.planned) : null; });
  protected readonly coverage = computed(() => { const d = this.data(); return d ? pct(d.coverage.covered, d.coverage.total) : null; });
  protected readonly offShare = computed(() => { const d = this.data(); return d ? pct(d.offSchedule.count, d.adherence.done) : null; });
  protected readonly adherenceDelta = computed(() => { const d = this.data(); const a = this.adherence(); return d && a !== null && d.adherence.previousPct !== null ? a - d.adherence.previousPct : null; });
  protected readonly coverageDelta = computed(() => { const d = this.data(); const c = this.coverage(); return d && c !== null && d.coverage.previousPct !== null ? c - d.coverage.previousPct : null; });
  protected readonly offDelta = computed(() => { const d = this.data(); return d && d.offSchedule.previous !== null ? d.offSchedule.count - d.offSchedule.previous : null; });
  protected readonly lagging = computed(() => { const d = this.data(); return d ? laggingLine(d) : null; });
  protected readonly dayMax = computed(() => Math.max(1, ...(this.data()?.visitsPerDay.flatMap((x) => [x.planned, x.done]) ?? [1])));
  protected readonly lowDay = computed(() => lowestDay(this.data()?.visitsPerDay ?? []));
  protected readonly weakClass = computed(() => weakestClass(this.data()?.coverageByClass ?? []));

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

  protected readonly weekRows = computed(() => [...(this.data()?.weekPlans.rows ?? [])].sort((a, b) => WEEK_ORDER.indexOf(a.status) - WEEK_ORDER.indexOf(b.status)));
  protected readonly week = computed(() => weekCounts(this.data()?.weekPlans.rows ?? []));

  /** The page title: where the quarter is heading, and which product line is furthest behind. */
  protected readonly title = computed(() => {
    const t = this.totals();
    if (!this.data() || t.share === null) return this.i18n.t('district.dash.title');
    const l = this.lagging();
    const base = { q: this.quarter(), pct: Math.round(t.share * 100), line: l?.name ?? '', share: Math.round((l?.share ?? 0) * 100) };
    return this.fill(l && l.share < 1 ? 'district.dash.headline' : 'district.dash.headlineOk', base);
  });
  protected readonly classNote = computed(() => {
    const w = this.weakClass();
    return w && w.missed > 0 ? this.fill('district.dash.classNote', { c: w.classCode, n: w.missed, total: w.total }) : '';
  });

  ngOnInit(): void { this.load(); }

  setMonth(m: string): void { if (/^\d{4}-\d{2}$/.test(m)) { this.month.set(m); this.load(); } }

  load(): void {
    this.loadFailed.set(false);
    this.api.dashboard(this.month()).subscribe({
      next: (d) => { this.data.set(d); this.loaded.set(true); },
      error: () => { this.loadFailed.set(true); this.loaded.set(true); },
    });
  }

  /** Fills {name} placeholders in a translated sentence. */
  protected fill(key: string, values: Record<string, string | number>): string {
    return Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), this.i18n.t(key));
  }
  protected delta(points: number): string { return `${points > 0 ? '+' : ''}${points}`; }
  protected ptsText(points: number): string { return this.fill('district.dash.ptsVs', { n: this.delta(points), month: this.prevName() }); }
  protected offText(diff: number): string {
    return diff === 0 ? this.fill('district.dash.sameAs', { month: this.prevName() }) : this.fill(diff < 0 ? 'district.dash.fewer' : 'district.dash.more', { n: Math.abs(diff), month: this.prevName() });
  }

  protected ratio(r: DashboardRep): number { return r.planned > 0 ? r.done / r.planned : 1; }
  protected repPct(r: DashboardRep): number | null { return pct(r.done, r.planned); }
  protected covPct(r: DashboardRep): number | null { return pct(r.covered, r.doctors); }
  protected covRatio(r: DashboardRep): number { return r.doctors > 0 ? r.covered / r.doctors : 1; }
  protected stale(r: DashboardRep): boolean { return syncStale(r.lastSync); }
  protected behind(r: DashboardRep): boolean { return this.ratio(r) < 0.8; }
  protected classPct(c: { covered: number; total: number }): number { return pct(c.covered, c.total) ?? 0; }
  protected tone(share: number | null): string { return shareTone(share); }
  protected ring(c: { covered: number; total: number }): string { return `${(c.total > 0 ? c.covered / c.total : 0) * RING} ${RING}`; }
  protected bar(v: number): number { return (v / this.dayMax()) * 100; }
  protected pctText(v: number | null): string { return v === null ? '–' : `${v}%`; }
  protected waitingIcon(kind: WaitingKind): IconName { return WAITING_ICON[kind]; }
  protected weekIcon(s: WeekPlanStatus): IconName { return s === 'approved' ? 'check' : s === 'waiting' ? 'send' : s === 'sent_back' ? 'x' : 'clock'; }
  protected initials(name: string): string { return name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase(); }
  protected money(v: number): string { return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { maximumFractionDigits: 0 }).format(v); }
  protected millions(v: number): string { return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v / 1e6); }
  protected when(iso: string | null): string {
    return iso ? new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '–';
  }
  protected dueText(r: WeekPlanRow): string {
    const due = this.data()?.weekPlans.dueDate;
    if (r.visits !== null) return this.fill('district.dash.nVisits', { n: r.visits });
    return due ? this.fill('district.dash.due', { date: new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${due}T00:00:00`)) }) : '';
  }
  protected dayLabel(iso: string): string { return String(Number(iso.slice(8, 10))); }

  /** Points for a small line chart, scaled to its own highest and lowest value. */
  protected spark(values: number[]): string {
    if (values.length < 2) return '';
    const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
    return values.map((v, i) => `${(i / (values.length - 1)) * 62 + 1},${22 - ((v - lo) / span) * 18}`).join(' ');
  }
  protected sparkBars(values: number[]): { x: number; h: number }[] {
    const hi = Math.max(1, ...values), w = 64 / values.length;
    return values.map((v, i) => ({ x: i * w + 2, h: Math.max(2, (v / hi) * 20) }));
  }

  exportSales(): void {
    const d = this.data();
    if (!d) return;
    const rows: Cell[][] = [[this.i18n.t('district.dash.line'), this.i18n.t('district.dash.salesToDate'), this.i18n.t('district.dash.target'), this.i18n.t('district.dash.salesForecast'), '%']];
    for (const l of this.lines()) rows.push([l.name, Math.round(l.actual), Math.round(l.target), Math.round(l.forecast), l.share === null ? null : Math.round(l.share * 100)]);
    downloadSheet(`sales-q${this.quarter()}-${this.month()}`, rows);
  }

  exportReps(): void {
    const t = (k: string) => this.i18n.t(k);
    const rows: Cell[][] = [[t('district.dash.rep'), t('district.dash.done'), t('district.dash.planned'), t('district.dash.adherence'), t('district.dash.coverage'), t('district.dash.offSchedule'), t('district.dash.samples'), t('district.dash.lastSync')]];
    for (const r of this.reps()) rows.push([r.repName, r.done, r.planned, this.repPct(r), this.covPct(r), r.offSchedule, r.samples, r.lastSync]);
    downloadSheet(`reps-${this.month()}`, rows);
  }

  print(): void { window.print(); }

  private nameOf(month: string, withYear = true): string {
    return new Intl.DateTimeFormat(this.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', withYear ? { month: 'long', year: 'numeric' } : { month: 'long' }).format(new Date(`${month}-01T00:00:00`));
  }
}
