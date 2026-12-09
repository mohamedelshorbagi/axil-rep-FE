import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable, switchMap } from 'rxjs';
import { DECK_FILE_TYPES, DeckDetail, DeckVersion, DecksApi, SlideUsage, kindKey } from '../../core/decks/decks.api';
import { FilesApi, saveBlob } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';

interface Preview { versionNo: number; kind: 'pdf' | 'image'; url: string; frame: SafeResourceUrl; src: SafeUrl }

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** One presentation: its versions, a preview, a new version, its name and state, and the time spent per slide. */
@Component({
  selector: 'app-deck-detail',
  imports: [DatePipe, DecimalPipe, FormsModule, Button, Message, Tag, TPipe],
  templateUrl: './deck-detail.html',
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-block: 0.5rem; }
    h3 { margin: 1.25rem 0 0.4rem; font-size: 0.95rem; }
    .version { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; padding-block: 0.45rem; border-block-end: 1px solid var(--line); font-size: 0.9rem; }
    .end { margin-inline-start: auto; }
    .muted { color: var(--ink6); }
    .short { inline-size: 9rem; }
    input, select { padding: 0.4rem 0.55rem; border: 1px solid var(--line); border-radius: 8px; background: var(--surf); color: var(--ink); }
    .link { background: none; border: 0; padding: 0; cursor: pointer; color: var(--p6); }
    .danger { color: var(--p-red-600, #dc2626); }
    .viewer { margin-block-start: 0.75rem; }
    iframe, img { display: block; inline-size: 100%; border: 1px solid var(--line); border-radius: 10px; }
    iframe { block-size: 24rem; }
    img { max-block-size: 24rem; object-fit: contain; }
    .usage { list-style: none; margin: 0 0 0.4rem; padding: 0; display: grid; gap: 0.4rem; font-size: 0.87rem; }
    .usage li { display: grid; grid-template-columns: 5rem minmax(0, 1fr) 4.5rem 5.5rem; gap: 0.6rem; align-items: center; }
    .track { display: block; block-size: 8px; border-radius: 4px; background: var(--line2); }
    .track i { display: block; block-size: 100%; border-radius: 4px; background: var(--p6); }
  `,
})
export class DeckDetailView implements OnInit {
  readonly deckId = input.required<string>();
  /** The library list should be read again: a name, state or version changed. */
  readonly changed = output<void>();

  private readonly api = inject(DecksApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  protected readonly accept = Object.keys(DECK_FILE_TYPES).join(',');
  protected readonly kind = kindKey;
  protected readonly detail = signal<DeckDetail | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly preview = signal<Preview | null>(null);
  protected readonly usage = signal<SlideUsage[]>([]);
  protected readonly usageFailed = signal(false);
  protected readonly usageVersion = signal<number | null>(null);
  protected readonly publishedVersions = computed(() => this.detail()?.versions.filter((v) => v.status === 'published') ?? []);
  private readonly longest = computed(() => Math.max(1, ...this.usage().map((s) => s.averageSeconds)));

  title = '';
  slides: number | null = null;
  note = '';

  constructor() {
    inject(DestroyRef).onDestroy(() => this.closePreview());
  }

  ngOnInit(): void {
    this.show();
    this.loadUsage(null);
  }

  protected share(s: SlideUsage): number {
    return (s.averageSeconds / this.longest()) * 100;
  }

  loadUsage(version: number | null): void {
    this.usageVersion.set(version);
    this.usageFailed.set(false);
    this.api.usage(this.deckId(), version).subscribe({
      next: (r) => this.usage.set(r.slides),
      error: () => { this.usage.set([]); this.usageFailed.set(true); },
    });
  }

  rename(): void {
    const title = this.title.trim();
    if (!title) return;
    this.run(this.api.update(this.deckId(), { title }), () => this.refresh());
  }

  setActive(): void {
    const deck = this.detail()?.deck;
    if (deck) this.run(this.api.update(deck.id, { active: !deck.active }), () => this.refresh());
  }

  pick(event: Event): void {
    const f = (event.target as HTMLInputElement).files?.[0] ?? null;
    const known = !!f && f.type in DECK_FILE_TYPES;
    this.file.set(known ? f : null);
    this.error.set(f && !known ? 'decks.err.type' : null);
  }

  upload(): void {
    const f = this.file();
    if (!f) return;
    const slides = this.slides;
    if (slides !== null && (!Number.isInteger(slides) || slides < 1 || slides > 2000)) {
      this.error.set('decks.err.slides');
      return;
    }
    this.run(
      this.files.upload('deck_version', f).pipe(
        switchMap((stored) => this.api.addVersion(this.deckId(), { kind: DECK_FILE_TYPES[f.type], fileId: stored.id, slideCount: slides, note: this.note.trim() || null })),
      ),
      () => { this.resetUpload(); this.refresh(); },
    );
  }

  publish(v: DeckVersion): void {
    if (!window.confirm(this.i18n.t('decks.confirmPublish'))) return;
    this.run(this.api.publish(v.id), () => this.refresh());
  }

  remove(v: DeckVersion): void {
    if (!window.confirm(this.i18n.t('decks.confirmDelete'))) return;
    this.run(this.api.deleteDraft(v.id), () => { this.closePreview(); this.refresh(); });
  }

  download(v: DeckVersion): void {
    const ext = v.kind === 'image' ? '' : `.${v.kind}`;
    this.files.content(v.fileId).subscribe({ next: (b) => saveBlob(b, `${this.detail()?.deck.title}-v${v.versionNo}${ext}`), error: () => this.error.set('orders.err.failed') });
  }

  view(v: DeckVersion): void {
    const kind = v.kind === 'pdf' ? 'pdf' : 'image';
    this.files.content(v.fileId).subscribe({
      next: (b) => {
        this.closePreview();
        // The type is set here, never taken as sent: an uploaded file must not run as a page of this site.
        const type = kind === 'pdf' ? 'application/pdf' : IMAGE_TYPES.includes(b.type) ? b.type : 'image/png';
        const url = URL.createObjectURL(new Blob([b], { type }));
        this.preview.set({ versionNo: v.versionNo, kind, url, frame: this.sanitizer.bypassSecurityTrustResourceUrl(url), src: this.sanitizer.bypassSecurityTrustUrl(url) });
      },
      error: () => this.error.set('orders.err.failed'),
    });
  }

  closePreview(): void {
    const p = this.preview();
    if (p) URL.revokeObjectURL(p.url);
    this.preview.set(null);
  }

  /** One change at a time; a refusal by the server is shown and the screen re-read. */
  private run<T>(call: Observable<T>, done: (r: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: (r) => { this.busy.set(false); done(r); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(e.status === 409 ? 'decks.err.conflict' : e.status === 400 ? 'decks.err.rejected' : 'orders.err.failed');
        this.refresh();
      },
    });
  }

  private resetUpload(): void {
    this.file.set(null);
    this.slides = null;
    this.note = '';
    const el = this.picker()?.nativeElement;
    if (el) el.value = '';
  }

  private refresh(): void {
    this.changed.emit();
    this.show();
  }

  private show(): void {
    this.api.detail(this.deckId()).subscribe({
      next: (d) => { this.detail.set(d); this.title = d.deck.title; },
      error: () => this.error.set('orders.err.failed'),
    });
  }
}
