import { Columns } from '../../../shared/columns/columns';
import { StatusChip } from '../../../shared/status/status';
import { EmptyState } from '../../../shared/state/state';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { concatMap } from 'rxjs';
import { FilesApi } from '../../../core/files/files.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { ExpenseType, RepApi, localDay, serverMessage } from '../../../core/rep/rep.api';
import { Expense } from '../../../core/targets/targets.api';

const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** The rep's expense claims: send one with its receipt, and follow the manager's decision. */
@Component({
  selector: 'app-rep-expenses',
  imports: [FormsModule, Button, Message, TPipe, EmptyState, StatusChip, Columns],
  templateUrl: './my-expenses.html',
})
export class RepExpenses implements OnInit {
  private readonly api = inject(RepApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly today = localDay();
  protected readonly types = signal<ExpenseType[]>([]);
  protected readonly items = signal<Expense[]>([]);
  protected readonly busy = signal(false);
  protected readonly adding = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected typeId = '';
  protected amount: number | null = null;
  protected date = this.today;
  protected description = '';
  private receipt: File | null = null;
  private input: HTMLInputElement | null = null;
  /** One id per claim, so a repeated send is not a second claim. */
  private claimId = crypto.randomUUID();

  ngOnInit(): void {
    this.api.expenseTypes().subscribe({ next: (t) => this.types.set(t.filter((x) => x.active)), error: () => this.fail(null) });
    this.load();
  }

  pick(e: Event): void {
    this.input = e.target as HTMLInputElement;
    this.receipt = this.input.files?.[0] ?? null;
  }

  send(): void {
    const problem = !this.typeId || !this.date ? 'rep.expenses.err.fields'
      : !(this.amount !== null && this.amount > 0 && Math.round(this.amount * 100) / 100 === this.amount) ? 'rep.expenses.err.amount'
      : !this.receipt || !RECEIPT_TYPES.includes(this.receipt.type) ? 'rep.expenses.err.receipt'
      : null;
    if (problem) return this.notice.set({ severity: 'error', text: this.i18n.t(problem) });
    this.busy.set(true);
    this.notice.set(null);
    this.files.upload('expense_receipt', this.receipt!).pipe(
      concatMap((f) => this.api.submitExpense({
        expenseTypeId: this.typeId, amount: this.amount!, expenseDate: this.date, description: this.description.trim() || null, receiptFileId: f.id, clientClaimId: this.claimId,
      })),
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.typeId = '';
        this.amount = null;
        this.description = '';
        this.receipt = null;
        if (this.input) this.input.value = '';
        this.claimId = crypto.randomUUID();
        this.adding.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t('rep.expenses.sent') });
        this.load();
      },
      error: (e) => this.fail(e),
    });
  }

  private fail(e: unknown): void {
    this.busy.set(false);
    this.notice.set({ severity: 'error', text: serverMessage(e, this.i18n.t('orders.err.failed')) });
  }

  private load(): void {
    this.api.expenses().subscribe({ next: (p) => this.items.set(p.items), error: (e) => this.fail(e) });
  }
}
