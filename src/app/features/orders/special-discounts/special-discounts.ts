import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import {
  MAX_NOTE, SPECIAL_KINDS, SPECIAL_STATUSES, SpecialDiscountApi, SpecialDiscountDetail, SpecialDiscountQueueItem, decisionBase, discountAmount, validateDecision,
} from '../../../core/orders/special-discount.api';
import { serverMessage } from '../../admin/user-form';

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
  imports: [FormsModule, DatePipe, Button, InputNumber, Message, Paginator, Select, Textarea, TPipe, EmptyState, ErrorState, Skeleton, StatusChip],
  templateUrl: './special-discounts.html',
  styleUrl: './special-discounts.scss',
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
