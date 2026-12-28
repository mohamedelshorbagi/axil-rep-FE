import { Columns } from '../../../shared/columns/columns';
import { EmptyState } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { CoreRateApi, CoreRateEmployee } from '../../../core/core-rate/core-rate.api';
import { saveBlob } from '../../../core/files/files.api';
import { FrequencyApi, FrequencyReport } from '../../../core/frequency/frequency.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { PrintPageService } from '../../../core/print/print-page.service';
import { localDay, serverMessage } from '../../../core/rep/rep.api';

/** Completed visits per doctor in a month, split by employee and visit type. The server limits it to the reader's part of the tree. */
@Component({
  selector: 'app-frequency',
  imports: [FormsModule, Button, Message, TPipe, EmptyState, Columns],
  templateUrl: './frequency.html',
})
export class Frequency implements OnInit {
  private readonly api = inject(FrequencyApi);
  private readonly people = inject(CoreRateApi);
  private readonly prints = inject(PrintPageService);
  private readonly i18n = inject(I18nService);
  protected readonly employees = signal<CoreRateEmployee[]>([]);
  protected readonly report = signal<FrequencyReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected month = localDay().slice(0, 7);
  protected userId = '';

  ngOnInit(): void {
    this.people.employees().subscribe({ next: (e) => this.employees.set(e), error: (e: HttpErrorResponse) => this.fail(e) });
    this.load();
  }

  load(): void {
    if (!this.month) return;
    this.error.set(null);
    this.api.report(this.month, this.userId).subscribe({
      next: (r) => this.report.set(r),
      error: (e: HttpErrorResponse) => { this.report.set(null); this.fail(e); },
    });
  }

  excel(): void {
    this.api.xlsx(this.month, this.userId, this.i18n.lang()).subscribe({
      next: (b) => saveBlob(b, 'doctor-frequency.xlsx'),
      error: (e: HttpErrorResponse) => this.fail(e),
    });
  }

  print(): void {
    this.prints.open(this.api.printPath(this.month, this.userId)).subscribe({ error: (e: HttpErrorResponse) => this.fail(e) });
  }

  private fail(e: HttpErrorResponse): void {
    this.error.set(e.status === 403 ? this.i18n.t('reports.err.forbidden') : serverMessage(e, this.i18n.t('orders.err.failed')));
  }
}
