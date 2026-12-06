import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { TPipe } from '../../core/i18n/t.pipe';
import { MAX_NOTE, SpecialDiscountApi, SpecialDiscountStatusView } from '../../core/orders/special-discount.api';

/** Translation key of what is wrong with the note, or null when it can be sent. The note is optional. */
export function validateNote(note: string): string | null {
  return note.trim().length > MAX_NOTE ? 'special.err.noteLong' : null;
}

/** The pharmacy's special discount on one order: ask for it, then follow pending, approved or rejected. */
@Component({
  selector: 'app-special-discount-card',
  imports: [FormsModule, DatePipe, Button, Message, Tag, Textarea, TPipe],
  template: `
    @if (failed()) { <p-message severity="error" data-testid="special-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (view(); as v) {
      @if (v.request || v.canAsk) {
        <section class="special" data-testid="special">
          <h3>{{ 'special.title' | t }}</h3>
          @if (v.request; as r) {
            <p-tag [severity]="sev(r.status)" [value]="('special.status.' + r.status) | t" data-testid="special-status" />
            <span class="muted small">{{ r.requestedAt | date: 'medium' }}</span>
            @if (r.note) { <p class="muted" data-testid="special-note">{{ r.note }}</p> }
            @if (r.status === 'pending') { <p class="muted" data-testid="special-pending">{{ 'special.pendingHelp' | t }}</p> }
            @if (r.status === 'approved') {
              <p data-testid="special-approved">{{ 'special.approvedHelp' | t }} <strong class="ltr">{{ (r.amount ?? 0).toFixed(2) }}</strong></p>
            }
            @if (r.status === 'rejected') {
              <p data-testid="special-rejected">{{ 'special.rejectedHelp' | t }}@if (r.rejectReason) { <span class="reason"> {{ r.rejectReason }}</span> }</p>
            }
          } @else if (v.canAsk) {
            @if (!asking()) {
              <p class="muted small">{{ 'special.askHelp' | t }} <span class="ltr">{{ v.threshold.toFixed(2) }}</span></p>
              <p-button severity="secondary" [label]="'special.ask' | t" (onClick)="asking.set(true)" data-testid="special-ask" />
            } @else {
              <div class="box" data-testid="special-form">
                <label for="special-note">{{ 'special.note' | t }}</label>
                <textarea pTextarea id="special-note" rows="2" [(ngModel)]="note" [maxlength]="maxNote" data-testid="special-note-input"></textarea>
                @if (noteError(); as e) { <small class="err" data-testid="special-note-error">{{ e | t }}</small> }
                <div class="row">
                  <p-button [label]="'special.send' | t" [disabled]="busy()" (onClick)="send()" data-testid="special-send" />
                  <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="asking.set(false)" data-testid="special-dismiss" />
                </div>
              </div>
            }
          }
        </section>
      }
    }
  `,
  styles: `
    .special { margin-top: 0.75rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; }
    .special h3 { font-size: 1rem; margin: 0 0 0.4rem; }
    .box { display: flex; flex-direction: column; gap: 0.35rem; max-width: 28rem; }
    .row { display: flex; gap: 0.6rem; align-items: center; }
    .small { font-size: 0.85rem; }
    .err { color: var(--p-red-500, #ef4444); }
    .reason { font-style: italic; }
  `,
})
export class SpecialDiscountCard {
  private readonly api = inject(SpecialDiscountApi);

  readonly orderId = input.required<string>();
  /** The order's status. The card reads the request again when it changes (the order was cancelled, accepted ...). */
  readonly orderStatus = input<string>('');

  protected readonly maxNote = MAX_NOTE;
  protected readonly view = signal<SpecialDiscountStatusView | null>(null);
  protected readonly failed = signal(false);
  protected readonly asking = signal(false);
  protected readonly busy = signal(false);
  protected readonly noteError = signal<string | null>(null);
  protected note = '';

  constructor() {
    effect(() => {
      const id = this.orderId();
      this.orderStatus();
      untracked(() => this.load(id));
    });
  }

  protected sev(status: string): 'success' | 'warn' | 'danger' | 'secondary' {
    return status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warn';
  }

  private load(id: string): void {
    this.api.status(id).subscribe({
      next: (v) => { if (this.orderId() === id) { this.view.set(v); this.failed.set(false); } },
      error: () => { if (this.orderId() === id) this.failed.set(true); },
    });
  }

  send(): void {
    if (this.busy()) return;
    const bad = validateNote(this.note);
    this.noteError.set(bad);
    if (bad) return;
    const id = this.orderId();
    this.busy.set(true);
    this.api.ask(id, this.note.trim() || null).subscribe({
      next: (v) => { this.busy.set(false); this.asking.set(false); this.failed.set(false); this.view.set(v); },
      error: (e: unknown) => {
        this.busy.set(false);
        this.asking.set(false);
        // 409: someone asked first or the order moved on. Show what the server has now.
        if (e instanceof HttpErrorResponse && (e.status === 409 || e.status === 400)) this.load(id);
        else this.failed.set(true);
      },
    });
  }
}
