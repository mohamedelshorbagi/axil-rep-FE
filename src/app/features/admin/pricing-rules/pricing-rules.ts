import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { AdminApi, PricingRule } from '../../../core/admin/admin.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from '../user-form';

/** Translation key of the error for a rule value, or null when valid. Mirrors the server rules so mistakes show before the request. */
export function validateRule(key: string, value: number | null): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) return 'pricing.err.required';
  if (value < 0) return 'pricing.err.negative';
  if (Math.round(value * 10_000) / 10_000 !== value) return 'pricing.err.decimals';
  if (key === 'cash_discount_pct' && value > 100) return 'pricing.err.percent';
  if (key === 'points_expiry_months' && (!Number.isInteger(value) || value < 1 || value > 120)) return 'pricing.err.months';
  if (key === 'egp_per_point' && value <= 0) return 'pricing.err.positive';
  return null;
}

/** W-25: the pricing and loyalty rules. Each value is checked, then confirmed before it is saved. */
@Component({
  selector: 'app-admin-pricing-rules',
  imports: [FormsModule, Button, Dialog, InputNumber, Message, TPipe],
  templateUrl: './pricing-rules.html',
  styleUrl: '../admin.scss',
})
export class AdminPricingRules implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18nService);

  protected readonly rules = signal<PricingRule[]>([]);
  protected readonly draft = signal<Record<string, number | null>>({});
  protected readonly confirming = signal<PricingRule | null>(null);
  protected readonly saving = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  ngOnInit(): void {
    this.api.listPricingRules().subscribe({ next: (r) => this.load(r), error: (e) => this.fail(e) });
  }

  protected label(r: PricingRule): string {
    return this.i18n.t('pricing.rule.' + r.key);
  }

  protected setDraft(key: string, v: number | null): void {
    this.draft.update((d) => ({ ...d, [key]: v }));
  }

  protected changed(r: PricingRule): boolean {
    return this.draft()[r.key] !== r.value;
  }

  /** No error is shown for an untouched value. */
  protected errorOf(r: PricingRule): string | null {
    return this.changed(r) ? validateRule(r.key, this.draft()[r.key] ?? null) : null;
  }

  protected save(r: PricingRule): void {
    const value = this.draft()[r.key];
    if (value === null || value === undefined || validateRule(r.key, value)) return;
    this.saving.set(true);
    this.api.setPricingRule(r.key, value).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.confirming.set(null);
        this.rules.update((list) => list.map((x) => (x.key === saved.key ? saved : x)));
        this.setDraft(saved.key, saved.value);
        this.notice.set({ severity: 'success', text: this.i18n.t('pricing.saved') });
      },
      error: (e) => {
        this.saving.set(false);
        this.confirming.set(null);
        this.fail(e);
      },
    });
  }

  private load(rules: PricingRule[]): void {
    this.rules.set(rules);
    this.draft.set(Object.fromEntries(rules.map((r) => [r.key, r.value])));
  }

  private fail(e: unknown): void {
    this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(adminErrorKey(e)) });
  }
}
