import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { Product } from '../../core/catalog/catalog.api';
import { Doctor } from '../../core/doctors/doctors.api';
import { FilesApi } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Named, named } from '../../core/rep/rep-view';
import { DoctorRequest, Rating, RepApi, RepVisitDetail, VisitPresentation } from '../../core/rep/rep.api';
import { isFlagged } from '../../core/visits/visits.api';

interface Bar { slideNo: number; seconds: number; percent: number }
interface Shown { deck: VisitPresentation; bars: Bar[]; total: number; longest: Bar | null }

/** One bar for every slide of the presentation, shown or not, scaled to the longest one. */
export function slideBars(deck: VisitPresentation): Shown {
  const count = Math.max(deck.slideCount ?? 0, ...deck.slides.map((s) => s.slideNo), 0);
  const seconds = Array.from({ length: count }, (_, i) => deck.slides.filter((s) => s.slideNo === i + 1).reduce((n, s) => n + s.seconds, 0));
  const max = Math.max(...seconds, 0);
  const bars = seconds.map((s, i) => ({ slideNo: i + 1, seconds: s, percent: max ? Math.round((s / max) * 100) : 0 }));
  return { deck, bars, total: seconds.reduce((a, b) => a + b, 0), longest: bars.find((b) => max > 0 && b.seconds === max) ?? null };
}

/** A finished visit, read only: what happened, and how long each slide of each presentation was on screen. */
@Component({
  selector: 'app-rep-visit-summary',
  imports: [DatePipe, DecimalPipe, RouterLink, Button, Tag, TPipe],
  template: `
    @let d = detail();
    <header class="page-head">
      <div>
        <h1>{{ d.visit.doctorName ?? d.visit.pharmacyName }} · <bdi dir="ltr">{{ d.visit.createdAt | date: 'EEE d MMM, HH:mm' }}</bdi></h1>
        <p class="muted" data-testid="where">
          {{ where() }}
          @if (minutes(); as m) { @if (where()) { · } {{ m }} {{ 'rep.detail.minutes' | t }} }
        </p>
      </div>
      <div class="head-actions rp-row">
        <p-tag [severity]="flagged() ? 'warn' : 'success'" data-testid="gps"
          [value]="((flagged() ? 'rep.visits.flagged' : 'rep.detail.verified') | t) + (d.visit.distanceM !== null ? ' · ' + (d.visit.distanceM | number: '1.0-0') + ' ' + ('checkIns.meters' | t) : '')" />
        <a class="rp-link-btn" routerLink="/rep/visits">{{ 'menu.myVisits' | t }}</a>
      </div>
    </header>
    @if (d.visit.reason) { <div class="rp-banner warn">{{ d.visit.reason }}</div> }

    <div class="rp-halves" data-testid="summary">
      <section class="rp-card">
        <header><h2>{{ 'rep.detail.happened' | t }}</h2></header>
        <dl class="rp-kv">
          <dt>{{ 'rep.detail.products' | t }}</dt>
          <dd data-testid="presented">
            @for (r of ratings(); track r.productId) {
              <span class="rp-product">{{ product(r.productId) }} <bdi class="rp-stars" dir="ltr" [attr.aria-label]="r.rating + ' / 5'">{{ stars(r.rating) }}</bdi></span>
            } @empty { — }
          </dd>
          <dt>{{ 'rep.visit.notes' | t }}</dt><dd data-testid="notes">{{ d.report?.notes || '—' }}</dd>
          @if (d.report?.nextAction) { <dt>{{ 'rep.visit.nextAction' | t }}</dt><dd>{{ d.report!.nextAction }}</dd> }
          @if (d.report?.nextVisitDate) { <dt>{{ 'rep.visit.nextDate' | t }}</dt><dd><bdi dir="ltr">{{ d.report!.nextVisitDate }}</bdi></dd> }
          <dt>{{ 'rep.detail.requests' | t }}</dt>
          <dd>
            @for (r of requests(); track r.id) { <div data-testid="request">{{ 'rep.kind.' + r.kind | t }}{{ r.details ? ': ' + r.details : '' }}</div> } @empty { — }
          </dd>
          <dt>{{ 'rep.visit.samples' | t }}</dt>
          <dd>
            @for (s of d.samples; track s.id) { <div data-testid="sample"><bdi dir="ltr">{{ s.units }} ×</bdi> {{ name(s) }}</div> } @empty { — }
            @if (d.visit.signatureFileId) { <p-tag severity="success" [value]="'rep.detail.signed' | t" data-testid="signed" /> }
          </dd>
        </dl>
        @for (n of d.voiceNotes; track n.id; let i = $index) {
          <div class="rp-item" data-testid="voice-note">
            <span><strong>{{ 'rep.voice.note' | t }} {{ i + 1 }}</strong>
              @if (n.durationS) { <small><bdi dir="ltr">{{ n.durationS }}</bdi> {{ 'rep.seconds' | t }}</small> }</span>
            @if (audio()[n.fileId]; as src) { <audio controls [src]="src"></audio> }
            @else { <p-button size="small" severity="secondary" [label]="'rep.detail.play' | t" (onClick)="listen(n.fileId)" data-testid="listen" /> }
          </div>
        }
        @if (audioFailed()) { <p class="muted">{{ 'orders.err.failed' | t }}</p> }
      </section>

      <div>
        @for (s of shown(); track s.deck.deckId) {
          <section class="rp-card" data-testid="presentation">
            <header><h2>{{ 'rep.detail.edetailing' | t }}: {{ s.deck.title }}, {{ s.bars.length }} {{ 'rep.detail.slides' | t }}</h2></header>
            <div class="bars">
              @for (b of s.bars; track b.slideNo) {
                <div class="bar-row" data-testid="slide">
                  <span>{{ 'rep.detail.slide' | t }} {{ b.slideNo }}</span>
                  <span class="track" aria-hidden="true"><i [style.inline-size.%]="b.percent"></i></span>
                  <bdi dir="ltr">{{ b.seconds }} s</bdi>
                </div>
              }
            </div>
            <p class="muted" data-testid="total">
              {{ 'rep.detail.total' | t }} <bdi dir="ltr">{{ s.total }} s</bdi>.
              @if (s.longest; as l) { {{ 'rep.detail.longest' | t }} {{ l.slideNo }} (<bdi dir="ltr">{{ l.seconds }} s</bdi>). }
            </p>
          </section>
        } @empty {
          <section class="rp-card">
            <header><h2>{{ 'rep.detail.edetailing' | t }}</h2></header>
            <p class="muted" data-testid="no-presentation">{{ (unavailable() ? 'rep.detail.unavailable' : 'rep.detail.noPresentation') | t }}</p>
          </section>
        }
      </div>
    </div>
  `,
  styles: `
    .bars { display: grid; gap: 0.6rem; padding: 0.9rem 1rem 0; }
    .bar-row { display: grid; grid-template-columns: 5rem minmax(0, 1fr) 3.5rem; align-items: center; gap: 0.75rem; font-size: 0.9rem; }
    .bar-row bdi { text-align: end; }
    .track { block-size: 0.6rem; border-radius: 999px; background: var(--line2); overflow: hidden; }
    .track i { display: block; block-size: 100%; border-radius: 999px; background: var(--p6); }
    audio { max-inline-size: 14rem; block-size: 2.2rem; }
  `,
})
export class RepVisitSummary implements OnInit, OnDestroy {
  readonly detail = input.required<RepVisitDetail>();

  private readonly api = inject(RepApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);

  protected readonly ratings = signal<Rating[]>([]);
  private readonly products = signal<Product[]>([]);
  protected readonly requests = signal<DoctorRequest[]>([]);
  private readonly doctor = signal<Doctor | null>(null);
  private readonly specialties = signal<Named[]>([]);
  private readonly decks = signal<VisitPresentation[]>([]);
  protected readonly unavailable = signal(false);
  protected readonly audio = signal<Partial<Record<string, string>>>({});
  protected readonly audioFailed = signal(false);
  private readonly urls: string[] = [];

  protected readonly shown = computed(() => this.decks().map(slideBars));
  protected readonly flagged = computed(() => isFlagged(this.detail().visit));
  protected readonly where = computed(() => {
    const d = this.doctor();
    return [named(this.specialties(), d?.specialtyId ?? null, this.i18n.lang()), d?.clinicAddress].filter(Boolean).join(' · ');
  });
  /** Whole minutes between check-in and finish. */
  protected readonly minutes = computed(() => {
    const v = this.detail().visit;
    return v.completedAt ? Math.round((Date.parse(v.completedAt) - Date.parse(v.createdAt)) / 60_000) : 0;
  });

  ngOnInit(): void {
    const v = this.detail().visit;
    const quiet = () => undefined;
    this.api.products().subscribe({ next: (p) => this.products.set(p.items), error: quiet });
    this.api.ratings(v.id).subscribe({ next: (r) => this.ratings.set(r.ratings), error: quiet });
    this.api.visitPresentations(v.id).subscribe({ next: (p) => this.decks.set(p), error: () => this.unavailable.set(true) });
    this.api.requests().subscribe({ next: (p) => this.requests.set(p.items.filter((r) => r.visitId === v.id)), error: quiet });
    if (v.doctorId) {
      this.api.doctor(v.doctorId).subscribe({ next: (d) => this.doctor.set(d), error: quiet });
      this.api.names('specialties').subscribe({ next: (s) => this.specialties.set(s), error: quiet });
    }
  }

  ngOnDestroy(): void {
    this.urls.forEach((u) => URL.revokeObjectURL(u));
  }

  protected name(p: { nameEn: string; nameAr: string }): string { return this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn; }
  protected product(id: string): string {
    const p = this.products().find((x) => x.id === id);
    return p ? this.name(p) : '';
  }
  protected stars(n: number): string { return '★'.repeat(n) + '☆'.repeat(5 - n); }

  protected listen(fileId: string): void {
    this.audioFailed.set(false);
    this.files.content(fileId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        this.urls.push(url);
        this.audio.update((a) => ({ ...a, [fileId]: url }));
      },
      error: () => this.audioFailed.set(true),
    });
  }
}
