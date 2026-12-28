import { StatusChip } from '../../../shared/status/status';
import { EmptyState, ErrorState } from '../../../shared/state/state';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Observable, concatMap, of } from 'rxjs';
import { Product } from '../../../core/catalog/catalog.api';
import { FilesApi } from '../../../core/files/files.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import {
  DoctorRequest, MAX_DETAILS, MAX_NEXT_ACTION, MAX_NOTES, MAX_REMINDER, ManifestItem, REQUEST_KINDS, RepApi, RepVisitDetail, SampleBalance, serverMessage,
} from '../../../core/rep/rep.api';
import { DeckPlayer } from '../deck-player/deck-player';
import { SignaturePad } from '../signature-pad/signature-pad';
import { RepVisitSummary } from '../visit-summary/visit-summary';
import { Recording, VoiceRecorder } from '../voice-recorder/voice-recorder';

/**
 * One visit from check-in to finish: present, hand over samples, write the report, voice notes, requests and
 * reminders, rate what was presented and finish. A finished visit is read only (the server locks it).
 */
@Component({
  selector: 'app-rep-visit',
  imports: [DatePipe, DecimalPipe, FormsModule, Button, Message, Tag, Textarea, TPipe, DeckPlayer, SignaturePad, VoiceRecorder, RepVisitSummary, EmptyState, ErrorState, StatusChip],
  templateUrl: './visit.html',
  styleUrl: './visit.scss',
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
        // a finished visit is shown by its own screen, which reads what it needs
        if (d.visit.status === 'completed') return;
        this.api.products().subscribe({ next: (p) => this.products.set(p.items), error: () => this.products.set([]) });
        this.api.manifest().subscribe({ next: (m) => this.decks.set(m), error: () => this.decks.set([]) });
        this.notes = d.report?.notes ?? '';
        this.nextAction = d.report?.nextAction ?? '';
        this.nextDate = d.report?.nextVisitDate ?? '';
        this.loadBag(d);
        if (d.samples.length > 0) {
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
