import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  MAX_NOTE, SPECIAL_KINDS, SPECIAL_STATUSES, SpecialDiscountApi, SpecialDiscountDetail, SpecialDiscountQueueItem, decisionBase, discountAmount, validateDecision,
} from '../../core/orders/special-discount.api';
import { serverMessage } from '../admin/user-form';

const PAGE_SIZE = 15;

type Mode = 'approve' | 'reject' | null;

/** Translation key of what is wrong with a rejection reason, or null when it can be sent. */
export function validateRejectReason(reason: string): string | null {
  if (!reason.trim()) return 'desk.err.reasonRequired';
  return reason.trim().length > MAX_NOTE ? 'orders.err.reasonLong' : null;
}

/** Sales manager: the requests for a special discount. The value must be entered before approving. */
@Component({
  selector: 'app-special-discounts',
  imports: [FormsModule, DatePipe, Button, InputNumber, Message, Paginator, Select, Tag, Textarea, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'special.mgrTitle' | t }}</h1>
        <p class="muted">{{ 'special.mgrSubtitle' | t }}</p>
      </div>
    </header>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

    <div class="filters">
      <p-select [options]="statusOptions()" optionLabel="label" optionValue="value" [(ngModel)]="status" (ngModelChange)="reload()"
        [placeholder]="'orders.all' | t" [showClear]="true" appendTo="body" data-testid="status-filter" />
    </div>

    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'special.empty' | t }}</p> }

    <ul class="orders">
      @for (r of items(); track r.orderId) {
        <li class="order" data-testid="request">
          <div class="row">
            <strong class="ltr" data-testid="order-no">#{{ r.orderNo }}</strong>
            <span data-testid="pharmacy">{{ r.pharmacyName }}</span>
            <p-tag [severity]="sev(r.requestStatus)" [value]="('special.status.' + r.requestStatus) | t" data-testid="request-status" />
            <span class="muted">{{ r.requestedAt | date: 'short' }}</span>
            <span class="ltr amount">{{ money(r.orderNet) }}</span>
            <p-button severity="secondary" [text]="true" [label]="(openId() === r.orderId ? 'orders.hide' : 'orders.details') | t" (onClick)="toggle(r)" data-testid="toggle" />
          </div>
          @if (r.note) { <p class="muted small" data-testid="queue-note">{{ r.note }}</p> }

          @if (openId() === r.orderId) {
            <section class="detail" data-testid="detail">
              @if (detailFailed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }
              @if (detail(); as d) {
                <table class="lines">
                  <tbody>
                    @for (l of d.order.lines; track l.productId) {
                      <tr data-testid="line">
                        <td>{{ lang() === 'ar' ? l.nameAr : l.nameEn }}</td>
                        <td class="ltr">{{ l.qtyAccepted ?? l.qtyRequested }}</td>
                        <td class="ltr end">{{ money(l.unitNetPrice) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
                <table class="sum">
                  <tr><th>{{ 'cart.gross' | t }}</th><td class="ltr">{{ money(d.order.gross) }}</td></tr>
                  @if (d.order.productDiscount > 0) { <tr><th>{{ 'cart.productDiscount' | t }}</th><td class="ltr">{{ money(d.order.productDiscount) }}</td></tr> }
                  @if (d.order.cashDiscount > 0) { <tr><th>{{ 'cart.cashDiscount' | t }}</th><td class="ltr">{{ money(d.order.cashDiscount) }}</td></tr> }
                  @if (d.order.specialDiscount > 0) { <tr><th>{{ 'special.discount' | t }}</th><td class="ltr" data-testid="applied">{{ money(d.order.specialDiscount) }}</td></tr> }
                  @if (d.order.pointsValue > 0) { <tr><th>{{ 'cart.pointsValue' | t }}</th><td class="ltr">{{ money(d.order.pointsValue) }}</td></tr> }
                  <tr class="net"><th>{{ 'cart.net' | t }}</th><td class="ltr" data-testid="detail-net">{{ money(d.order.net) }}</td></tr>
                </table>
                @if (d.request.note) { <p class="muted">{{ d.request.note }}</p> }

                @if (d.request.status === 'pending' && d.order.status === 'awaiting') {
                  <div class="actions">
                    <p-button [label]="'special.approve' | t" (onClick)="start('approve')" data-testid="approve" />
                    <p-button severity="danger" [outlined]="true" [label]="'special.reject' | t" (onClick)="start('reject')" data-testid="reject" />
                  </div>
                } @else if (d.request.status === 'approved') {
                  <p data-testid="decided">{{ 'special.approvedHelp' | t }} <strong class="ltr">{{ money(d.request.amount ?? 0) }}</strong></p>
                } @else if (d.request.status === 'rejected') {
                  <p data-testid="decided">{{ 'special.rejectedHelp' | t }} <span class="reason">{{ d.request.rejectReason }}</span></p>
                } @else {
                  <p class="muted" data-testid="moved">{{ 'special.orderMoved' | t }}</p>
                }

                @if (mode() === 'approve') {
                  <div class="form" data-testid="approve-form">
                    <div class="row">
                      <p-select [options]="kindOptions()" optionLabel="label" optionValue="value" [(ngModel)]="kind" appendTo="body" data-testid="kind" />
                      <p-inputnumber [(ngModel)]="value" [min]="0" [minFractionDigits]="0" [maxFractionDigits]="2" [useGrouping]="false" [showButtons]="false"
                        [placeholder]="'special.value' | t" data-testid="value" />
                    </div>
                    @if (value() === null) {
                      <small class="muted" data-testid="value-hint">{{ 'special.enterValue' | t }}</small>
                    } @else if (problem(d); as e) {
                      <small class="err" data-testid="form-error">{{ e | t }}</small>
                    } @else {
                      <p class="preview" data-testid="preview">{{ 'special.takesOff' | t }} <strong class="ltr">{{ money(amount(d)) }}</strong> · {{ 'cart.net' | t }} <strong class="ltr">{{ money(newNet(d)) }}</strong></p>
                    }
                    <div class="row">
                      <p-button [label]="'special.confirmApprove' | t" [disabled]="busy() || value() === null || problem(d) !== null" (onClick)="approve(d)" data-testid="confirm-approve" />
                      <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="mode.set(null)" data-testid="dismiss" />
                    </div>
                  </div>
                }

                @if (mode() === 'reject') {
                  <div class="form" data-testid="reject-form">
                    <label for="why">{{ 'desk.reason' | t }}</label>
                    <textarea pTextarea id="why" rows="2" [(ngModel)]="reason" [maxlength]="maxReason" data-testid="reason"></textarea>
                    @if (formError(); as e) { <small class="err" data-testid="form-error">{{ e | t }}</small> }
                    <div class="row">
                      <p-button severity="danger" [label]="'special.confirmReject' | t" [disabled]="busy()" (onClick)="reject(d)" data-testid="confirm-reject" />
                      <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="mode.set(null)" data-testid="dismiss" />
                    </div>
                  </div>
                }
              }
            </section>
          }
        </li>
      }
    </ul>

    <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" [showCurrentPageReport]="false" />
  `,
  styles: `
    .filters { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
    .filters p-select { min-width: 14rem; }
    .orders { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
    .order { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; min-width: 0; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .amount { margin-inline-start: auto; font-weight: 600; }
    .small { font-size: 0.85rem; margin: 0.25rem 0 0; }
    .detail { margin-top: 0.6rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; }
    .lines, .sum { width: 100%; border-collapse: collapse; }
    .lines td { padding: 0.2rem 0.4rem; }
    .end, .sum td { text-align: end; }
    .sum th { text-align: start; font-weight: 400; }
    .sum .net th, .sum .net td { font-weight: 700; border-top: 1px solid var(--p-content-border-color, #ddd); }
    .actions { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 0.75rem; }
    .form { display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.6rem; max-width: 28rem; }
    .preview { margin: 0; }
    .reason { font-style: italic; }
    .err { color: var(--p-red-500, #ef4444); }
  `,
})
export class SpecialDiscounts implements OnInit {
  private readonly api = inject(SpecialDiscountApi);
  private readonly i18n = inject(I18nService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly maxReason = MAX_NOTE;
  protected readonly lang = this.i18n.lang;

  protected readonly items = signal<SpecialDiscountQueueItem[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly openId = signal<string | null>(null);
  protected readonly detail = signal<SpecialDiscountDetail | null>(null);
  protected readonly detailFailed = signal(false);
  protected readonly mode = signal<Mode>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  protected status: string | null = 'pending';
  protected readonly kind = signal<string>('percent');
  protected readonly value = signal<number | null>(null);
  protected reason = '';

  protected readonly statusOptions = computed(() => SPECIAL_STATUSES.map((s) => ({ value: s, label: this.i18n.t(`special.status.${s}`) })));
  protected readonly kindOptions = computed(() => SPECIAL_KINDS.map((k) => ({ value: k, label: this.i18n.t(`special.kind.${k}`) })));

  ngOnInit(): void {
    this.load();
  }

  protected money = (v: number) => v.toFixed(2);
  protected sev = (s: string): 'success' | 'warn' | 'danger' => (s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : 'warn');
  protected problem = (d: SpecialDiscountDetail): string | null => validateDecision(this.kind(), this.value(), d.order);
  protected amount = (d: SpecialDiscountDetail): number => discountAmount(this.kind(), this.value(), decisionBase(d.order));
  protected newNet = (d: SpecialDiscountDetail): number => Math.round((decisionBase(d.order) - this.amount(d) - d.order.pointsValue) * 100) / 100;

  reload(): void {
    this.first.set(0);
    this.closeDetail();
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.closeDetail();
    this.load();
  }

  private load(): void {
    this.api.list(this.status, this.first(), PAGE_SIZE).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }

  private closeDetail(): void {
    this.openId.set(null);
    this.detail.set(null);
    this.mode.set(null);
  }

  toggle(r: SpecialDiscountQueueItem): void {
    if (this.openId() === r.orderId) return this.closeDetail();
    this.closeDetail();
    this.openId.set(r.orderId);
    this.detailFailed.set(false);
    this.fetch(r.orderId);
  }

  private fetch(id: string): void {
    this.api.get(id).subscribe({
      next: (d) => { if (this.openId() === id) this.show(d); },
      error: () => { if (this.openId() === id) this.detailFailed.set(true); },
    });
  }

  private show(d: SpecialDiscountDetail): void {
    this.detail.set(d);
    this.mode.set(null);
    this.reset();
  }

  private reset(): void {
    this.kind.set('percent');
    this.value.set(null);
    this.reason = '';
    this.formError.set(null);
  }

  start(m: Exclude<Mode, null>): void {
    this.reset();
    this.mode.set(m);
  }

  approve(d: SpecialDiscountDetail): void {
    if (this.busy()) return;
    const value = this.value();
    const bad = validateDecision(this.kind(), value, d.order);
    this.formError.set(bad);
    if (bad || value === null) return;
    this.run(this.api.approve(d.order.id, this.kind(), value), 'special.approvedOk');
  }

  reject(d: SpecialDiscountDetail): void {
    if (this.busy()) return;
    const bad = validateRejectReason(this.reason);
    this.formError.set(bad);
    if (bad) return;
    this.run(this.api.reject(d.order.id, this.reason.trim()), 'special.rejectedOk');
  }

  private run(call: ReturnType<SpecialDiscountApi['approve']>, okKey: string): void {
    const id = this.openId();
    this.busy.set(true);
    call.subscribe({
      next: (d) => {
        this.busy.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t(okKey) });
        if (this.openId() === id) this.show(d);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        const conflict = e instanceof HttpErrorResponse && e.status === 409;
        this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(conflict ? 'special.err.conflict' : 'orders.err.failed') });
        if (conflict && id) {
          // the request or the order moved first: show it the way it is now
          this.fetch(id);
          this.load();
        }
      },
    });
  }
}
