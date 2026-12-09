import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { MAX_BODY, MAX_TITLE, OFFER_CHANNELS, OFFER_STATUSES, Offer, OfferDraft, OfferPreview, OffersApi, emptyDraft, offerActions, toDraft, toInput, validateOffer } from '../../core/offers/offers.api';
import { PublicArea, RegistrationsApi } from '../../core/registrations/registrations.api';

/** Sales manager: time-limited offers sent to pharmacies by push, or push and SMS. A draft can be edited and previewed (who gets it, SMS cost estimate) before it is sent once. */
@Component({
  selector: 'app-offers',
  imports: [FormsModule, DatePipe, Button, Message, Tag, Textarea, TPipe],
  templateUrl: './offers.html',
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.75rem; }
    .form { display: grid; gap: 0.5rem; max-width: 40rem; margin-bottom: 1rem; padding: 0.75rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; }
    .form label { display: grid; gap: 0.2rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .list { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .card { border: 1px solid var(--p-content-border-color, #ddd); border-radius: 0.5rem; padding: 0.6rem 0.75rem; display: grid; gap: 0.4rem; }
  `,
})
export class Offers implements OnInit {
  private readonly api = inject(OffersApi);
  private readonly areasApi = inject(RegistrationsApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly maxTitle = MAX_TITLE;
  protected readonly maxBody = MAX_BODY;
  protected readonly statuses = ['', ...OFFER_STATUSES];
  protected readonly channels = OFFER_CHANNELS;
  protected readonly act = (o: Offer) => offerActions(o.status);
  protected readonly status = signal('');
  protected readonly items = signal<Offer[]>([]);
  protected readonly areas = signal<PublicArea[]>([]);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly form = signal<OfferDraft | null>(null);
  protected readonly editing = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly preview = signal<OfferPreview | null>(null);
  protected readonly previewId = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  protected sev(s: string): 'info' | 'success' | 'secondary' { return s === 'sent' ? 'success' : s === 'cancelled' ? 'secondary' : 'info'; }

  ngOnInit(): void {
    this.load();
    this.areasApi.areas().subscribe({ next: (a) => this.areas.set(a), error: () => this.areas.set([]) });
  }

  setStatus(s: string): void { this.status.set(s); this.preview.set(null); this.load(); }
  startNew(): void { this.editing.set(null); this.formError.set(null); this.form.set(emptyDraft()); }
  edit(o: Offer): void { this.editing.set(o.id); this.formError.set(null); this.form.set(toDraft(o)); }

  save(): void {
    const d = this.form();
    if (!d) return;
    const err = validateOffer(d);
    if (err) return this.formError.set(err);
    this.formError.set(null);
    const id = this.editing();
    this.run(id ? this.api.update(id, toInput(d)) : this.api.create(toInput(d)), 'offers.saved', () => this.form.set(null));
  }

  showPreview(o: Offer): void {
    this.api.preview(o.id).subscribe({ next: (p) => { this.preview.set(p); this.previewId.set(o.id); }, error: (e: HttpErrorResponse) => this.fail(e) });
  }

  send(o: Offer): void {
    this.busy.set(true); this.notice.set(null);
    this.api.send(o.id).subscribe({
      next: (r) => { this.busy.set(false); this.notice.set({ severity: 'success', text: this.i18n.t('offers.sent').replace('{n}', String(r.notified)).replace('{f}', String(r.failed)) }); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.fail(e); this.load(); },
    });
  }

  cancel(o: Offer): void { this.run(this.api.cancel(o.id), 'offers.cancelled'); }
  remove(o: Offer): void { this.run(this.api.remove(o.id), 'offers.deleted'); }

  private run(call: Observable<unknown>, doneKey: string, after?: () => void): void {
    this.busy.set(true); this.notice.set(null);
    call.subscribe({
      next: () => { this.busy.set(false); this.notice.set({ severity: 'success', text: this.i18n.t(doneKey) }); this.preview.set(null); after?.(); this.load(); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.fail(e); },
    });
  }

  private fail(e: HttpErrorResponse): void { this.notice.set({ severity: 'error', text: (e.error as { error?: string } | null)?.error ?? this.i18n.t('orders.err.failed') }); }

  private load(): void {
    this.api.list(this.status()).subscribe({
      next: (r) => { this.items.set(r); this.loaded.set(true); this.loadFailed.set(false); },
      error: () => this.loadFailed.set(true),
    });
  }
}
