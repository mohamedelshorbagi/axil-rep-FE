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
import { SalesArea, SalesAreasApi } from '../../core/sales-areas/sales-areas.api';

/** Sales manager: time-limited offers sent to pharmacies by push, or push and SMS. A draft can be edited and previewed (who gets it, SMS cost estimate) before it is sent once. */
@Component({
  selector: 'app-offers',
  imports: [FormsModule, DatePipe, Button, Message, Tag, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'offers.title' | t }}</h1><p class="muted">{{ 'offers.subtitle' | t }}</p></div>
      <p-button [label]="'offers.new' | t" (onClick)="startNew()" data-testid="new" /></header>

    <div class="tabs">
      @for (s of statuses; track s) {
        <p-button size="small" [severity]="status() === s ? 'primary' : 'secondary'" [outlined]="status() !== s" [label]="(s ? 'offers.status.' + s : 'plans.all') | t" (onClick)="setStatus(s)" [attr.data-testid]="'tab-' + (s || 'all')" />
      }
    </div>

    @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }
    @if (loadFailed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }

    @if (form(); as d) {
      <section class="form" data-testid="form">
        <label>{{ 'offers.titleEn' | t }} <input type="text" [(ngModel)]="d.titleEn" [maxlength]="maxTitle" data-testid="title-en" /></label>
        <label>{{ 'offers.titleAr' | t }} <input type="text" dir="rtl" [(ngModel)]="d.titleAr" [maxlength]="maxTitle" data-testid="title-ar" /></label>
        <label>{{ 'offers.bodyEn' | t }} <textarea pTextarea rows="2" [(ngModel)]="d.bodyEn" [maxlength]="maxBody"></textarea></label>
        <label>{{ 'offers.bodyAr' | t }} <textarea pTextarea rows="2" dir="rtl" [(ngModel)]="d.bodyAr" [maxlength]="maxBody"></textarea></label>
        <div class="row">
          <label>{{ 'offers.starts' | t }} <input type="datetime-local" [(ngModel)]="d.startsAt" class="ltr" data-testid="starts" /></label>
          <label>{{ 'offers.ends' | t }} <input type="datetime-local" [(ngModel)]="d.endsAt" class="ltr" data-testid="ends" /></label>
        </div>
        <div class="row">
          <label>{{ 'offers.channel' | t }}
            <select [(ngModel)]="d.channel" data-testid="channel">@for (c of channels; track c) { <option [value]="c">{{ 'offers.channel.' + c | t }}</option> }</select></label>
          <label>{{ 'offers.audience' | t }}
            <select [(ngModel)]="d.areaId" data-testid="area"><option value="">{{ 'offers.allAreas' | t }}</option>@for (a of areas(); track a.id) { <option [value]="a.id">{{ lang() === 'ar' ? a.nameAr : a.nameEn }}</option> }</select></label>
        </div>
        @if (formError(); as e) { <p-message severity="error" data-testid="form-error">{{ e | t }}</p-message> }
        <div class="row">
          <p-button [label]="'common.save' | t" [disabled]="busy()" (onClick)="save()" data-testid="save" />
          <p-button severity="secondary" [text]="true" [label]="'common.cancel' | t" (onClick)="form.set(null)" />
        </div>
      </section>
    }

    @if (loaded() && items().length === 0 && !loadFailed()) { <p class="muted" data-testid="empty">{{ 'offers.empty' | t }}</p> }
    <ul class="list">
      @for (o of items(); track o.id) {
        <li class="card" data-testid="offer">
          <div class="row">
            <strong data-testid="offer-title">{{ lang() === 'ar' ? o.titleAr : o.titleEn }}</strong>
            <p-tag [severity]="sev(o.status)" [value]="'offers.status.' + o.status | t" data-testid="status" />
            <span class="muted">{{ 'offers.channel.' + o.channel | t }}</span>
            <span class="muted ltr">{{ o.startsAt | date: 'short' }} → {{ o.endsAt | date: 'short' }}</span>
          </div>
          @if (lang() === 'ar' ? o.bodyAr : o.bodyEn; as b) { <p class="muted">{{ b }}</p> }
          @if (preview(); as p) {
            @if (previewId() === o.id) {
              <p data-testid="preview">{{ 'offers.recipients' | t }}: <strong>{{ p.recipients }}</strong>
                @if (o.channel === 'push_sms') { · {{ 'offers.sms' | t }}: <strong>{{ p.smsCount }}</strong> · {{ 'offers.cost' | t }}: <strong class="ltr">{{ p.smsEstimatedCost.toFixed(2) }}</strong> }</p>
            }
          }
          <div class="row">
            @if (act(o).edit) { <p-button size="small" severity="secondary" [outlined]="true" [label]="'offers.edit' | t" (onClick)="edit(o)" data-testid="edit" /> }
            @if (act(o).preview) { <p-button size="small" severity="secondary" [outlined]="true" [label]="'offers.preview' | t" (onClick)="showPreview(o)" data-testid="preview-btn" /> }
            @if (act(o).send) { <p-button size="small" [label]="'offers.send' | t" [disabled]="busy()" (onClick)="send(o)" data-testid="send" /> }
            @if (act(o).cancel) { <p-button size="small" severity="danger" [outlined]="true" [label]="'offers.cancel' | t" [disabled]="busy()" (onClick)="cancel(o)" data-testid="cancel" /> }
            @if (act(o).remove) { <p-button size="small" severity="danger" [text]="true" [label]="'offers.delete' | t" [disabled]="busy()" (onClick)="remove(o)" data-testid="delete" /> }
          </div>
        </li>
      }
    </ul>
  `,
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
  private readonly areasApi = inject(SalesAreasApi);
  private readonly i18n = inject(I18nService);
  protected readonly lang = this.i18n.lang;
  protected readonly maxTitle = MAX_TITLE;
  protected readonly maxBody = MAX_BODY;
  protected readonly statuses = ['', ...OFFER_STATUSES];
  protected readonly channels = OFFER_CHANNELS;
  protected readonly act = (o: Offer) => offerActions(o.status);
  protected readonly status = signal('');
  protected readonly items = signal<Offer[]>([]);
  protected readonly areas = signal<SalesArea[]>([]);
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
    this.areasApi.areas().subscribe({ next: (a) => this.areas.set(a.filter((x) => x.active)), error: () => this.areas.set([]) });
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
