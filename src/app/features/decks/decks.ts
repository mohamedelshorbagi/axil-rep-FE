import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { AdminApi, MasterItem } from '../../core/admin/admin.api';
import { AuthService } from '../../core/auth/auth.service';
import { DECK_FILE_TYPES, Deck, DeckDetail, DeckVersion, DecksApi, kindKey } from '../../core/decks/decks.api';
import { FilesApi } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Icon } from '../../shared/icon';
import { DeckDetailView } from './deck-detail';

type Filter = 'all' | 'published' | 'draft' | 'inactive';

interface Card { deck: Deck; draft: DeckVersion | null; shown: DeckVersion | null }

/** Presentations (the e-detailing library): a card per presentation, uploading a new one, and its details. */
@Component({
  selector: 'app-decks',
  imports: [FormsModule, Button, Dialog, Message, Tag, TPipe, Icon, DeckDetailView],
  templateUrl: './decks.html',
  styles: `
    .muted { color: var(--ink6); }
    p-message { display: block; margin-block-end: 0.75rem; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 1rem; }
    .deck { position: relative; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: var(--surf); }
    .cover { display: grid; place-items: center; aspect-ratio: 16 / 8; background: linear-gradient(135deg, var(--p1), var(--p0)); color: var(--p8); }
    .cover app-icon { inline-size: 3rem; block-size: 3rem; }
    .state { position: absolute; inset-block-start: 0.6rem; inset-inline-start: 0.6rem; display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .body { display: flex; flex-direction: column; gap: 0.4rem; padding: 0.8rem 0.9rem 0.9rem; }
    .body b { font-size: 1rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-block-start: 0.25rem; }
    .actions.end { justify-content: flex-end; }
    .form { display: flex; flex-direction: column; gap: 0.75rem; }
    .form label { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.87rem; font-weight: 500; }
    .form input:not([type='file']), .form select { padding: 0.5rem 0.65rem; border: 1px solid var(--line); border-radius: 8px; background: var(--surf); color: var(--ink); }
    .form label.drop { align-items: center; gap: 0.4rem; padding: 1.4rem; text-align: center; border: 2px dashed var(--line3); border-radius: 14px; color: var(--ink6); cursor: pointer; }
    .drop app-icon { inline-size: 2rem; block-size: 2rem; }
    .drop b { color: var(--ink); overflow-wrap: anywhere; }
    .drop small { font-weight: 400; }
  `,
})
export class Decks implements OnInit {
  private readonly api = inject(DecksApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly admin = inject(AdminApi);

  protected readonly accept = Object.keys(DECK_FILE_TYPES).join(',');
  protected readonly kind = kindKey;
  protected readonly filters: Filter[] = ['all', 'published', 'draft', 'inactive'];
  protected readonly filter = signal<Filter>('all');
  private readonly cards = signal<Card[]>([]);
  protected readonly lines = signal<MasterItem[]>([]);
  protected readonly file = signal<File | null>(null);
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly openId = signal<string | null>(null);

  protected readonly shown = computed(() => {
    const f = this.filter();
    return this.cards().filter(({ deck }) =>
      f === 'all' ? true : f === 'published' ? deck.latestPublished !== null : f === 'draft' ? deck.draftVersion !== null : !deck.active,
    );
  });
  protected readonly openTitle = computed(() => this.cards().find((c) => c.deck.id === this.openId())?.deck.title ?? '');

  title = '';
  lineId = '';
  slides: number | null = null;
  note = '';
  /** The presentation already made for this upload, so a failed file step is retried without making a second one. */
  private made: Deck | null = null;

  protected ar(): boolean {
    return this.i18n.lang() === 'ar';
  }

  protected lineName(id: string | null): string {
    const l = this.lines().find((x) => x.id === id);
    return l ? (this.ar() ? l.nameAr : l.nameEn) : '';
  }

  ngOnInit(): void {
    this.load();
    // product lines can only be listed with master_data.manage; without it a presentation is made for no particular line
    if (this.auth.hasPermission('master_data.manage')) {
      this.admin.listMaster('product-lines', false).subscribe({ next: (l) => this.lines.set(l), error: () => this.lines.set([]) });
    }
  }

  openUpload(): void {
    this.title = '';
    this.lineId = '';
    this.slides = null;
    this.note = '';
    this.made = null;
    this.file.set(null);
    this.formError.set(null);
    this.notice.set(null);
    this.uploading.set(true);
  }

  openDetail(deck: Deck): void {
    this.notice.set(null);
    this.openId.set(deck.id);
  }

  pick(event: Event): void {
    this.choose((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.choose(event.dataTransfer?.files?.[0] ?? null);
  }

  /** Makes the presentation, uploads the file and adds it as a draft version. */
  create(): void {
    const title = this.title.trim();
    const file = this.file();
    if (!title || !file || this.busy()) return;
    const slides = this.slides;
    if (slides !== null && (!Number.isInteger(slides) || slides < 1 || slides > 2000)) {
      this.formError.set('decks.err.slides');
      return;
    }
    this.busy.set(true);
    this.formError.set(null);
    const deck$ = this.made ? of(this.made) : this.api.create(title, this.lineId || null).pipe(tap((d) => (this.made = d)));
    deck$
      .pipe(
        switchMap((deck) =>
          this.files.upload('deck_version', file).pipe(
            switchMap((stored) => this.api.addVersion(deck.id, { kind: DECK_FILE_TYPES[file.type], fileId: stored.id, slideCount: slides, note: this.note.trim() || null })),
          ),
        ),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.uploading.set(false);
          this.notice.set('decks.uploaded');
          this.load();
        },
        error: (e: HttpErrorResponse) => {
          this.busy.set(false);
          this.formError.set(e.status === 400 ? 'decks.err.rejected' : 'orders.err.failed');
          this.load();
        },
      });
  }

  publish(v: DeckVersion): void {
    if (this.busy() || !window.confirm(this.i18n.t('decks.confirmPublish'))) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.api.publish(v.id).subscribe({
      next: () => { this.busy.set(false); this.notice.set('decks.publishedNotice'); this.load(); },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(e.status === 409 ? 'decks.err.conflict' : 'orders.err.failed');
        this.load();
      },
    });
  }

  /** The list does not say which file a presentation holds, so each one's versions are read as well. */
  load(): void {
    this.api
      .list()
      .pipe(
        switchMap((decks) =>
          decks.length
            ? forkJoin(decks.map((deck) => this.api.detail(deck.id).pipe(catchError(() => of(null)), map((d) => card(deck, d)))))
            : of([] as Card[]),
        ),
      )
      .subscribe({
        next: (c) => { this.cards.set(c); this.loaded.set(true); },
        error: () => this.error.set('orders.err.failed'),
      });
  }

  private choose(f: File | null): void {
    const known = !!f && f.type in DECK_FILE_TYPES;
    this.file.set(known ? f : null);
    this.formError.set(f && !known ? 'decks.err.type' : null);
    // the file's name is a good first title; whatever was typed is kept
    if (known && !this.title.trim()) this.title = f.name.replace(/\.[^.]+$/, '');
  }
}

function card(deck: Deck, detail: DeckDetail | null): Card {
  const versions = detail?.versions ?? [];
  const draft = versions.find((v) => v.status === 'draft') ?? null;
  return { deck, draft, shown: versions.find((v) => v.status === 'published') ?? draft };
}
