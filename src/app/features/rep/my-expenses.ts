import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { concatMap } from 'rxjs';
import { FilesApi } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { ExpenseType, RepApi, localDay, serverMessage } from '../../core/rep/rep.api';
import { Expense } from '../../core/targets/targets.api';

const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** The rep's expense claims: send one with its receipt, and follow the manager's decision. */
@Component({
  selector: 'app-rep-expenses',
  imports: [FormsModule, Button, Message, Tag, TPipe],
  template: `
    <header class="page-head">
      <div><h1>{{ 'menu.myExpenses' | t }}</h1><p class="muted">{{ 'rep.expenses.subtitle' | t }}</p></div>
      <div class="head-actions">
        <p-button [label]="(adding() ? 'rep.expenses.cancel' : 'rep.expenses.new') | t" [severity]="adding() ? 'secondary' : 'primary'" (onClick)="adding.set(!adding())" data-testid="new" />
      </div>
    </header>
    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

    @if (adding()) {
      <section class="rp-panel">
        <h2>{{ 'rep.expenses.new' | t }}</h2>
        <div class="rp-row">
          <select [(ngModel)]="typeId" data-testid="type">
            <option value="">{{ 'rep.expenses.type' | t }}</option>
            @for (t of types(); track t.id) { <option [value]="t.id">{{ lang() === 'ar' ? t.nameAr : t.nameEn }}</option> }
          </select>
          <input type="number" min="0" step="0.01" dir="ltr" [(ngModel)]="amount" [placeholder]="'rep.expenses.amount' | t" data-testid="amount" />
          <input type="date" dir="ltr" [(ngModel)]="date" [max]="today" data-testid="date" />
          <input [(ngModel)]="description" maxlength="500" [placeholder]="'rep.expenses.description' | t" />
        </div>
        <label class="rp-field">{{ 'rep.expenses.receipt' | t }}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="pick($event)" data-testid="receipt" />
        </label>
        <div class="rp-row"><p-button [label]="'rep.expenses.send' | t" [disabled]="busy()" (onClick)="send()" data-testid="send" /></div>
      </section>
    }

    <section class="rp-card">
      @if (items().length > 0) {
        <div class="rp-scroll">
          <table class="rp-table">
            <thead><tr>
              <th>{{ 'rep.col.date' | t }}</th><th>{{ 'rep.col.type' | t }}</th><th class="num">{{ 'rep.col.amount' | t }}</th><th>{{ 'rep.col.status' | t }}</th><th>{{ 'rep.col.note' | t }}</th>
            </tr></thead>
            <tbody>
              @for (x of items(); track x.id) {
                <tr data-testid="claim">
                  <td><bdi dir="ltr">{{ x.expenseDate }}</bdi></td>
                  <td>{{ lang() === 'ar' ? x.typeNameAr : x.typeNameEn }}</td>
                  <td class="num"><bdi dir="ltr">{{ x.amount.toFixed(2) }}</bdi></td>
                  <td><p-tag [severity]="x.status === 'approved' ? 'success' : x.status === 'rejected' ? 'danger' : 'info'" [value]="'expenses.status.' + x.status | t" /></td>
                  <td>{{ x.rejectReason || x.description || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else { <p class="muted" data-testid="empty">{{ 'expenses.empty' | t }}</p> }
    </section>
  `,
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
