import { Columns } from '../../../shared/columns/columns';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Observable } from 'rxjs';
import { CoreRateApi, CoreRateEmployee, CoreRateReport, CoreRateRow, CoreRateTargets, PERIODS, Period } from '../../../core/core-rate/core-rate.api';
import { saveBlob } from '../../../core/files/files.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { PrintPageService } from '../../../core/print/print-page.service';
import { addDays, localDay, serverMessage } from '../../../core/rep/rep.api';

/** Core Rate: completed doctor visits against the daily target. The server decides whose figures are shown and who may set targets. */
@Component({
  selector: 'app-core-rate',
  imports: [FormsModule, Button, Message, TPipe, Columns],
  templateUrl: './core-rate.html',
  styleUrl: './core-rate.scss',
})
export class CoreRate implements OnInit {
  private readonly api = inject(CoreRateApi);
  private readonly prints = inject(PrintPageService);
  private readonly i18n = inject(I18nService);
  protected readonly periods = PERIODS;
  protected readonly period = signal<Period>('day');
  protected readonly employees = signal<CoreRateEmployee[]>([]);
  protected readonly report = signal<CoreRateReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** The employee whose targets are being set. */
  protected readonly editing = signal<CoreRateRow | null>(null);
  protected readonly targets = signal<CoreRateTargets | null>(null);
  protected date = localDay();
  protected userId = '';
  protected defaultFrom = localDay();
  protected defaultVisits: number | null = null;
  protected overrideDay = localDay();
  protected overrideVisits: number | null = null;

  ngOnInit(): void {
    this.api.employees().subscribe({ next: (e) => this.employees.set(e), error: (e: HttpErrorResponse) => this.fail(e) });
    this.load();
  }

  choose(p: Period): void { this.period.set(p); this.load(); }

  load(): void {
    if (!this.date) return;
    this.error.set(null);
    this.api.report(this.period(), this.date, this.userId).subscribe({
      next: (r) => this.report.set(r),
      error: (e: HttpErrorResponse) => { this.report.set(null); this.fail(e); },
    });
  }

  excel(): void {
    this.api.xlsx(this.period(), this.date, this.userId, this.i18n.lang()).subscribe({
      next: (b) => saveBlob(b, 'core-rate.xlsx'),
      error: (e: HttpErrorResponse) => this.fail(e),
    });
  }

  print(): void {
    this.prints.open(this.api.printPath(this.period(), this.date, this.userId)).subscribe({ error: (e: HttpErrorResponse) => this.fail(e) });
  }

  edit(row: CoreRateRow): void {
    this.editing.set(row);
    this.targets.set(null);
    this.notice.set(null);
    this.defaultVisits = null;
    this.overrideVisits = null;
    this.overrideDay = this.date;
    this.loadTargets();
  }
  close(): void { this.editing.set(null); }

  private loadTargets(): void {
    const row = this.editing();
    if (!row) return;
    // the next two weeks from the chosen date, so existing overrides can be seen and removed
    this.api.targets(row.userId, this.date, addDays(this.date, 13)).subscribe({ next: (t) => this.targets.set(t), error: (e: HttpErrorResponse) => this.fail(e) });
  }

  protected valid(visits: number | null, day: string): boolean { return !!day && visits !== null && Number.isInteger(visits) && visits >= 0; }

  saveDefault(): void {
    const row = this.editing();
    if (row && this.valid(this.defaultVisits, this.defaultFrom)) this.save(this.api.setDefault(row.userId, this.defaultFrom, this.defaultVisits!));
  }
  saveDay(): void {
    const row = this.editing();
    if (row && this.valid(this.overrideVisits, this.overrideDay)) this.save(this.api.setDay(row.userId, this.overrideDay, this.overrideVisits!));
  }
  clearDay(day: string): void {
    const row = this.editing();
    if (row) this.save(this.api.clearDay(row.userId, day));
  }

  private save(action: Observable<unknown>): void {
    this.busy.set(true);
    this.error.set(null);
    action.subscribe({
      next: () => { this.busy.set(false); this.notice.set(this.i18n.t('coreRate.saved')); this.loadTargets(); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.fail(e); },
    });
  }

  private fail(e: HttpErrorResponse): void {
    this.error.set(e.status === 403 ? this.i18n.t('reports.err.forbidden') : serverMessage(e, this.i18n.t('orders.err.failed')));
  }
}
