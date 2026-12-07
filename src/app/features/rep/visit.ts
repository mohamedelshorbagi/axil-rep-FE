import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Observable, concatMap, of } from 'rxjs';
import { Product } from '../../core/catalog/catalog.api';
import { FilesApi } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  DoctorRequest, MAX_DETAILS, MAX_NEXT_ACTION, MAX_NOTES, MAX_REMINDER, ManifestItem, REQUEST_KINDS, RepApi, RepVisitDetail, SampleBalance, serverMessage,
} from '../../core/rep/rep.api';
import { DeckPlayer } from './deck-player';
import { SignaturePad } from './signature-pad';
import { Recording, VoiceRecorder } from './voice-recorder';

/**
 * One visit from check-in to finish: present, hand over samples, write the report, voice notes, requests and
 * reminders, rate what was presented and finish. A finished visit is read only (the server locks it).
 */
@Component({
  selector: 'app-rep-visit',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, Button, Message, Tag, Textarea, TPipe, DeckPlayer, SignaturePad, VoiceRecorder],
  template: `
    @if (failed()) { <p-message severity="error" data-testid="load-error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (detail(); as d) {
      <header class="page-head"><div>
        <h1>{{ d.visit.doctorName ?? d.visit.pharmacyName }}</h1>
        <p class="muted"><bdi dir="ltr">{{ d.visit.createdAt | date: 'short' }}</bdi></p>
      </div></header>

      <section class="rp-panel" [class.rp-warn]="!d.visit.withinZone" data-testid="banner">
        <div class="rp-row">
          <p-tag [severity]="done() ? 'success' : 'info'" [value]="'visits.status.' + d.visit.status | t" />
          @if (d.visit.distanceM !== null) { <span>{{ d.visit.distanceM | number: '1.0-0' }} {{ 'checkIns.meters' | t }}</span> }
          @if (!d.visit.withinZone) { <p-tag severity="warn" [value]="'visits.far' | t" /> }
          @if (d.visit.reason) { <span class="muted">{{ d.visit.reason }}</span> }
        </div>
      </section>

      @if (notice(); as n) { <p-message [severity]="n.severity" data-testid="notice">{{ n.text }}</p-message> }

      @if (openRequests().length > 0) {
        <section class="rp-panel" data-testid="open-requests">
          <h2>{{ 'rep.visit.openRequests' | t }}</h2>
          @for (r of openRequests(); track r.id) { <p><strong>{{ 'rep.kind.' + r.kind | t }}</strong> {{ r.details }}</p> }
        </section>
      }

      @if (done()) {
        <section class="rp-panel" data-testid="summary">
          <h2>{{ 'rep.visit.summary' | t }}</h2>
          @if (d.report; as r) {
            <p>{{ r.notes }}</p>
            @if (r.nextAction) { <p><span class="muted">{{ 'rep.visit.nextAction' | t }}:</span> {{ r.nextAction }}</p> }
            @if (r.nextVisitDate) { <p><span class="muted">{{ 'rep.visit.nextDate' | t }}:</span> <bdi dir="ltr">{{ r.nextVisitDate }}</bdi></p> }
          }
          @for (s of d.samples; track s.id) { <p>{{ name(s) }} × <bdi dir="ltr">{{ s.units }}</bdi></p> }
          @if (d.voiceNotes.length > 0) { <p class="muted">{{ 'rep.voice.title' | t }}: {{ d.voiceNotes.length }}</p> }
          <div class="rp-row"><a class="rp-link-btn" routerLink="/rep/today">{{ 'rep.visit.backToday' | t }}</a></div>
        </section>
      } @else {
        <section class="rp-panel">
          <h2>{{ 'rep.visit.present' | t }}</h2>
          <div class="fchips">
            @for (p of products(); track p.id) {
              <button type="button" [attr.aria-pressed]="chosen().includes(p.id)" (click)="toggle(p.id)" data-testid="product">{{ name(p) }}</button>
            }
          </div>
          @for (deck of shownDecks(); track deck.versionId) {
            <div class="rp-line" data-testid="deck">
              <strong>{{ deck.title }}</strong><span class="rp-end"></span>
              <p-button size="small" [label]="'rep.visit.show' | t" (onClick)="playing.set(deck)" data-testid="play" />
            </div>
          } @empty { <p class="muted">{{ 'rep.visit.noDecks' | t }}</p> }
        </section>

        @if (d.visit.doctorId) {
          <section class="rp-panel">
            <h2>{{ 'rep.visit.samples' | t }}</h2>
            @for (s of d.samples; track s.id) { <p data-testid="given">{{ name(s) }} × <bdi dir="ltr">{{ s.units }}</bdi></p> }
            @for (b of bag(); track b.productId) {
              <div class="rp-line" data-testid="bag-line">
                <span>{{ name(b) }}</span><span class="muted">{{ 'rep.samples.inBag' | t }}: <bdi dir="ltr">{{ b.units }}</bdi></span><span class="rp-end"></span>
                <p-button size="small" severity="secondary" label="−" [ariaLabel]="'rep.visit.less' | t" [disabled]="!units(b.productId)" (onClick)="step(b, -1)" data-testid="less" />
                <bdi dir="ltr" data-testid="units">{{ units(b.productId) }}</bdi>
                <p-button size="small" severity="secondary" label="+" [ariaLabel]="'rep.visit.more' | t" [disabled]="units(b.productId) >= b.units" (onClick)="step(b, 1)" data-testid="more" />
              </div>
            } @empty { <p class="muted">{{ 'rep.samples.empty' | t }}</p> }
            @if (picked().length > 0) {
              <div class="rp-row"><p-button size="small" [label]="'rep.visit.recordSamples' | t" [disabled]="busy()" (onClick)="recordSamples()" data-testid="record-samples" /></div>
            }
          </section>
        }

        @if (d.samples.length > 0) {
          <section class="rp-panel">
            <h2>{{ 'rep.visit.ratings' | t }}</h2>
            @for (s of d.samples; track s.id) {
              <div class="rp-line">
                <span>{{ name(s) }}</span><span class="rp-end"></span>
                <span class="stars" role="radiogroup" [attr.aria-label]="name(s)">
                  @for (n of stars; track n) {
                    <button type="button" role="radio" [attr.aria-checked]="rating(s.productId) === n" [attr.aria-label]="n" [class.on]="rating(s.productId) >= n" (click)="rate(s.productId, n)" data-testid="star">★</button>
                  }
                </span>
              </div>
            }
          </section>
        }

        <section class="rp-panel">
          <h2>{{ 'rep.visit.report' | t }}</h2>
          <label class="rp-field">{{ 'rep.visit.notes' | t }}<textarea pTextarea rows="3" [(ngModel)]="notes" [maxlength]="maxNotes" data-testid="notes"></textarea></label>
          <label class="rp-field">{{ 'rep.visit.nextAction' | t }}<input [(ngModel)]="nextAction" [maxlength]="maxNext" data-testid="next-action" /></label>
          <label class="rp-field">{{ 'rep.visit.nextDate' | t }}<input type="date" dir="ltr" [(ngModel)]="nextDate" /></label>
          <div class="rp-row"><p-button size="small" severity="secondary" [label]="'rep.visit.saveReport' | t" [disabled]="busy()" (onClick)="saveReport()" data-testid="save-report" /></div>
        </section>

        <section class="rp-panel">
          <h2>{{ 'rep.voice.title' | t }}</h2>
          @for (n of d.voiceNotes; track n.id; let i = $index) {
            <p data-testid="voice-note">{{ 'rep.voice.note' | t }} {{ i + 1 }} @if (n.durationS) { · <bdi dir="ltr">{{ n.durationS }}</bdi> {{ 'rep.seconds' | t }} }</p>
          }
          <app-voice-recorder (recorded)="saveVoice($event)" />
        </section>

        @if (d.visit.doctorId) {
          <section class="rp-panel">
            <h2>{{ 'rep.visit.followUp' | t }}</h2>
            <div class="rp-row">
              <select [(ngModel)]="requestKind" data-testid="request-kind">@for (k of kinds; track k) { <option [value]="k">{{ 'rep.kind.' + k | t }}</option> }</select>
              <input [(ngModel)]="requestDetails" [maxlength]="maxDetails" [placeholder]="'rep.visit.requestDetails' | t" data-testid="request-details" />
              <p-button size="small" severity="secondary" [label]="'rep.visit.addRequest' | t" [disabled]="busy()" (onClick)="addRequest()" data-testid="add-request" />
            </div>
            <div class="rp-row">
              <input [(ngModel)]="reminderText" [maxlength]="maxReminder" [placeholder]="'rep.reminders.text' | t" />
              <input type="datetime-local" dir="ltr" [(ngModel)]="reminderAt" />
              <p-button size="small" severity="secondary" [label]="'rep.reminders.add' | t" [disabled]="busy() || !reminderText.trim() || !reminderAt" (onClick)="addReminder()" />
            </div>
          </section>
        }

        <section class="rp-panel">
          <h2>{{ 'rep.visit.finishTitle' | t }}</h2>
          @if (d.samples.length > 0) {
            <p class="muted">{{ 'rep.visit.signHint' | t }}</p>
            <app-signature-pad (changed)="signature.set($event)" />
          }
          @if (blocker(); as b) { <p class="muted" data-testid="blocker">{{ b | t }}</p> }
          <div class="rp-row"><p-button [label]="'rep.visit.finish' | t" [disabled]="busy() || !!blocker()" (onClick)="finish()" data-testid="finish" /></div>
        </section>
      }
    }
    @if (playing(); as deck) { <app-deck-player [deck]="deck" [visitId]="done() ? null : playVisitId" (closed)="playing.set(null)" /> }
  `,
  styles: `
    .stars button { background: none; border: 0; cursor: pointer; font-size: 1.5rem; color: var(--line); padding: 0 0.1rem; }
    .stars button.on { color: #f5a623; }
  `,
})
export class RepVisitScreen implements OnInit {
  private readonly visitId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  private readonly api = inject(RepApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  protected get playVisitId(): string { return this.visitId; }
  protected readonly kinds = REQUEST_KINDS;
  protected readonly stars = [1, 2, 3, 4, 5] as const;
  protected readonly maxNotes = MAX_NOTES;
  protected readonly maxNext = MAX_NEXT_ACTION;
  protected readonly maxDetails = MAX_DETAILS;
  protected readonly maxReminder = MAX_REMINDER;

  protected readonly detail = signal<RepVisitDetail | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly products = signal<Product[]>([]);
  protected readonly chosen = signal<string[]>([]);
  private readonly decks = signal<ManifestItem[]>([]);
  protected readonly playing = signal<ManifestItem | null>(null);
  protected readonly bag = signal<SampleBalance[]>([]);
  private readonly handing = signal<Record<string, number>>({});
  private readonly ratings = signal<Record<string, number>>({});
  protected readonly openRequests = signal<DoctorRequest[]>([]);
  protected readonly signature = signal<File | null>(null);

  protected notes = '';
  protected nextAction = '';
  protected nextDate = '';
  protected requestKind: string = REQUEST_KINDS[0];
  protected requestDetails = '';
  protected reminderText = '';
  protected reminderAt = '';

  protected readonly done = computed(() => this.detail()?.visit.status === 'completed');
  protected readonly picked = computed(() => Object.entries(this.handing()).filter(([, units]) => units > 0).map(([productId, units]) => ({ productId, units })));
  /** Presentations of the chosen products' lines (and the general ones); all of them while nothing is chosen. */
  protected readonly shownDecks = computed(() => {
    const lines = new Set(this.products().filter((p) => this.chosen().includes(p.id)).map((p) => p.lineId));
    return lines.size === 0 ? this.decks() : this.decks().filter((d) => d.lineId === null || lines.has(d.lineId));
  });
  /** Why the visit cannot be finished yet, as a translation key. The server checks the same things. */
  protected readonly blocker = computed(() => {
    const d = this.detail();
    if (!d) return null;
    if (this.picked().length > 0) return 'rep.visit.unrecorded';
    if (d.samples.some((s) => !this.ratings()[s.productId])) return 'rep.visit.rateAll';
    return d.samples.length > 0 && !this.signature() ? 'rep.visit.needSignature' : null;
  });

  ngOnInit(): void {
    this.load(true);
    this.api.products().subscribe({ next: (p) => this.products.set(p.items), error: () => this.products.set([]) });
    this.api.manifest().subscribe({ next: (m) => this.decks.set(m), error: () => this.decks.set([]) });
  }

  protected name(p: { nameEn: string; nameAr: string }): string { return this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn; }
  protected units(productId: string): number { return this.handing()[productId] ?? 0; }
  protected rating(productId: string): number { return this.ratings()[productId] ?? 0; }
  protected toggle(id: string): void { this.chosen.update((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])); }
  protected step(b: SampleBalance, by: number): void {
    this.handing.update((h) => ({ ...h, [b.productId]: Math.min(Math.max((h[b.productId] ?? 0) + by, 0), b.units) }));
  }

  rate(productId: string, n: number): void {
    this.api.saveRatings(this.visitId, [{ productId, rating: n, comment: null }]).subscribe({
      next: () => this.ratings.update((r) => ({ ...r, [productId]: n })),
      error: (e) => this.fail(e),
    });
  }

  recordSamples(): void {
    this.run(this.api.addSamples(this.visitId, this.picked()), 'rep.visit.samplesSaved', () => this.handing.set({}));
  }

  saveReport(): void { this.run(this.api.saveReport(this.visitId, this.notes, this.nextAction, this.nextDate), 'rep.visit.reportSaved'); }

  saveVoice(r: Recording): void {
    this.run(this.files.upload('visit_voice_note', r.file).pipe(concatMap((f) => this.api.addVoiceNote(this.visitId, f.id, r.seconds))), 'rep.voice.saved');
  }

  addRequest(): void {
    const doctorId = this.detail()?.visit.doctorId;
    if (!doctorId) return;
    this.run(this.api.raiseRequest(doctorId, this.visitId, this.requestKind, this.requestDetails), 'rep.visit.requestSaved', () => (this.requestDetails = ''));
  }

  addReminder(): void {
    const doctorId = this.detail()?.visit.doctorId ?? null;
    this.run(this.api.addReminder(this.reminderText, new Date(this.reminderAt).toISOString(), doctorId, this.visitId), 'rep.reminders.saved', () => {
      this.reminderText = '';
      this.reminderAt = '';
    });
  }

  finish(): void {
    const signature = this.signature();
    const upload$: Observable<{ id: string } | null> = signature && this.detail()!.samples.length > 0 ? this.files.upload('visit_signature', signature) : of(null);
    const hasReport = !!(this.notes.trim() || this.nextAction.trim() || this.nextDate);
    const report$ = hasReport ? this.api.saveReport(this.visitId, this.notes, this.nextAction, this.nextDate) : of(null);
    this.run(report$.pipe(concatMap(() => upload$), concatMap((f) => this.api.complete(this.visitId, f?.id ?? null))), 'rep.visit.finished');
  }

  private run(action: Observable<unknown>, okKey: string, after?: () => void): void {
    this.busy.set(true);
    this.notice.set(null);
    action.subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t(okKey) });
        after?.();
        this.load(false);
      },
      error: (e) => { this.busy.set(false); this.fail(e); this.load(false); },
    });
  }

  private fail(e: unknown): void { this.notice.set({ severity: 'error', text: serverMessage(e, this.i18n.t('orders.err.failed')) }); }

  private load(first: boolean): void {
    this.api.visit(this.visitId).subscribe({
      next: (d) => {
        this.detail.set(d);
        // only the first read fills the form, so a later one never overwrites what is being typed
        if (!first) return this.loadBag(d);
        this.notes = d.report?.notes ?? '';
        this.nextAction = d.report?.nextAction ?? '';
        this.nextDate = d.report?.nextVisitDate ?? '';
        this.loadBag(d);
        if (d.visit.status !== 'completed' && d.samples.length > 0) {
          this.api.ratings(this.visitId).subscribe({ next: (r) => this.ratings.set(Object.fromEntries(r.ratings.map((x) => [x.productId, x.rating]))), error: () => {} });
        }
        if (d.visit.doctorId) {
          this.api.requests('open').subscribe({
            next: (p) => this.openRequests.set(p.items.filter((r) => r.doctorId === d.visit.doctorId && r.visitId !== d.visit.id)),
            error: () => {},
          });
        }
      },
      error: () => this.failed.set(true),
    });
  }

  private loadBag(d: RepVisitDetail): void {
    if (d.visit.status === 'completed' || !d.visit.doctorId) return;
    this.api.samples().subscribe({ next: (b) => this.bag.set(b.filter((x) => x.units > 0)), error: () => this.bag.set([]) });
  }
}
