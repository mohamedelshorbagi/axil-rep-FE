import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { PharmacySmsApi, PharmacySmsSwitches, SMS_SWITCH_KEYS, switchesChanged } from '../../core/orders/pharmacy-sms.api';

/** The three SMS switches of one pharmacy (special discount answers, offers, points), edited by tele sales. */
@Component({
  selector: 'app-pharmacy-sms-card',
  imports: [FormsModule, Button, Checkbox, Message, TPipe],
  template: `
    <section class="sms" data-testid="sms-card">
      <h3>{{ 'sms.switches' | t }}</h3>
      @if (failed()) { <p-message severity="error" data-testid="sms-error">{{ 'orders.err.failed' | t }}</p-message> }
      @if (notice()) { <p-message severity="success" data-testid="sms-saved">{{ notice() }}</p-message> }
      @if (value(); as v) {
        @for (k of keys; track k) {
          <label class="sw"><p-checkbox [binary]="true" [ngModel]="v[k]" (ngModelChange)="set(k, $event)" [attr.data-testid]="'sw-' + k" /> {{ 'sms.sw.' + k | t }}</label>
        }
        <p class="muted small" data-testid="sms-always">{{ 'sms.alwaysSent' | t }}</p>
        <p-button size="small" [label]="'common.save' | t" [disabled]="!dirty() || busy()" (onClick)="save()" data-testid="sms-save" />
      }
    </section>
  `,
  styles: `
    .sms { margin-top: 0.75rem; border-top: 1px solid var(--p-content-border-color, #ddd); padding-top: 0.5rem; display: grid; gap: 0.4rem; justify-items: start; }
    .sms h3 { font-size: 1rem; margin: 0; }
    .sw { display: inline-flex; gap: 0.5rem; align-items: center; }
  `,
})
export class PharmacySmsCard {
  private readonly api = inject(PharmacySmsApi);
  private readonly i18n = inject(I18nService);
  readonly pharmacyId = input.required<string>();

  protected readonly keys = SMS_SWITCH_KEYS;
  protected readonly value = signal<PharmacySmsSwitches | null>(null);
  protected readonly saved = signal<PharmacySmsSwitches | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal('');

  constructor() {
    effect(() => {
      const id = this.pharmacyId();
      untracked(() => {
        this.value.set(null); this.notice.set('');
        this.api.get(id).subscribe({ next: (s) => { this.value.set({ ...s }); this.saved.set(s); this.failed.set(false); }, error: () => this.failed.set(true) });
      });
    });
  }

  protected dirty(): boolean { const v = this.value(), s = this.saved(); return !!v && !!s && switchesChanged(v, s); }

  protected set(k: (typeof SMS_SWITCH_KEYS)[number], on: boolean): void {
    const v = this.value();
    if (v) this.value.set({ ...v, [k]: on });
    this.notice.set('');
  }

  protected save(): void {
    const v = this.value();
    if (!v) return;
    this.busy.set(true);
    this.api.set(this.pharmacyId(), v).subscribe({
      next: (s) => { this.value.set({ ...s }); this.saved.set(s); this.failed.set(false); this.busy.set(false); this.notice.set(this.i18n.t('sms.saved')); },
      error: () => { this.failed.set(true); this.busy.set(false); },
    });
  }
}
