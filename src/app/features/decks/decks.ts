import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable, switchMap } from 'rxjs';
import { AdminApi, MasterItem } from '../../core/admin/admin.api';
import { AuthService } from '../../core/auth/auth.service';
import { DECK_FILE_TYPES, Deck, DeckDetail, DeckVersion, DecksApi } from '../../core/decks/decks.api';
import { FilesApi, saveBlob } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';

/** Deck library management: create a deck, upload versions as drafts, publish them. */
@Component({
  selector: 'app-decks',
  imports: [DatePipe, FormsModule, Button, Message, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'decks.title' | t }}</h1><p class="muted">{{ 'decks.subtitle' | t }}</p></div></header>
    @if (error(); as e) { <p-message severity="error" data-testid="error">{{ e | t }}</p-message> }

    <form class="bar" (ngSubmit)="create()">
      <input name="title" maxlength="200" [(ngModel)]="title" [placeholder]="'decks.newTitle' | t" data-testid="new-title" />
      @if (lines().length) {
        <select name="line" [(ngModel)]="lineId" data-testid="new-line">
          <option value="">{{ 'decks.anyLine' | t }}</option>
          @for (l of lines(); track l.id) { <option [value]="l.id">{{ ar() ? l.nameAr : l.nameEn }}</option> }
        </select>
      }
      <p-button type="submit" size="small" [label]="'decks.create' | t" [disabled]="!title.trim() || busy()" data-testid="create" />
    </form>

    @if (loaded() && decks().length === 0) { <p class="muted" data-testid="empty">{{ 'decks.empty' | t }}</p> }
    <ul class="list">
      @for (d of decks(); track d.id) {
        <li class="item" data-testid="deck">
          <div class="head">
            <button type="button" class="link name" (click)="toggle(d)" data-testid="open">{{ d.title }}</button>
            @if (!d.active) { <p-tag severity="secondary" [value]="'decks.inactive' | t" /> }
            @if (d.latestPublished !== null) { <p-tag severity="success" [value]="('decks.published' | t) + ' v' + d.latestPublished" /> }
            @if (d.draftVersion !== null) { <p-tag severity="warn" [value]="('decks.draft' | t) + ' v' + d.draftVersion" /> }
            <button type="button" class="link end" (click)="setActive(d)" data-testid="active">{{ (d.active ? 'decks.deactivate' : 'decks.activate') | t }}</button>
          </div>
          @if (open(); as o) {
            @if (o.deck.id === d.id) {
              <div class="detail">
                @if (o.versions.length === 0) { <p class="muted">{{ 'decks.noVersions' | t }}</p> }
                @for (v of o.versions; track v.id) {
                  <div class="version" data-testid="version">
                    <b><bdi dir="ltr">v{{ v.versionNo }}</bdi></b>
                    <span>{{ v.kind }}</span>
                    @if (v.slideCount !== null) { <span>{{ v.slideCount }} {{ 'decks.slides' | t }}</span> }
                    <span class="muted"><bdi dir="ltr">{{ v.publishedAt ?? v.createdAt | date: 'short' }}</bdi></span>
                    @if (v.note) { <span class="muted">{{ v.note }}</span> }
                    <button type="button" class="link end" (click)="download(o, v)" data-testid="download">{{ 'decks.download' | t }}</button>
                    @if (v.status === 'draft') {
                      <button type="button" class="link" [disabled]="busy()" (click)="publish(v)" data-testid="publish">{{ 'decks.publish' | t }}</button>
                      <button type="button" class="link danger" [disabled]="busy()" (click)="remove(v)" data-testid="delete">{{ 'decks.delete' | t }}</button>
                    } @else { <p-tag severity="success" [value]="'decks.published' | t" /> }
                  </div>
                }
                <form class="bar" (ngSubmit)="upload()">
                  <input #picker type="file" [accept]="accept" (change)="pick($event)" data-testid="file" />
                  <input name="slides" type="number" min="1" max="2000" [(ngModel)]="slides" [placeholder]="'decks.slideCount' | t" />
                  <input name="note" maxlength="500" [(ngModel)]="note" [placeholder]="'decks.note' | t" />
                  <p-button type="submit" size="small" [label]="'decks.upload' | t" [loading]="busy()" [disabled]="!file() || busy()" data-testid="upload" />
                </form>
                <small class="muted">{{ 'decks.types' | t }}</small>
              </div>
            }
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-block: 0.5rem; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
    .item { padding: 0.75rem 1rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 12px; background: var(--p-content-background, #fff); }
    .head, .version { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    .detail { margin-block-start: 0.5rem; }
    input[type="number"] { inline-size: 11rem; }
    .version { padding-block: 0.35rem; border-block-end: 1px solid var(--p-content-border-color, #eee); }
    .end { margin-inline-start: auto; }
    .name { font-weight: 600; }
    .link { background: none; border: 0; padding: 0; cursor: pointer; color: var(--p-primary-color, #2563eb); }
    .danger { color: var(--p-red-600, #dc2626); }
  `,
})
export class Decks implements OnInit {
  private readonly api = inject(DecksApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly admin = inject(AdminApi);
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');
  protected readonly accept = Object.keys(DECK_FILE_TYPES).join(',');
  protected readonly decks = signal<Deck[]>([]);
  protected readonly lines = signal<MasterItem[]>([]);
  protected readonly open = signal<DeckDetail | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  title = '';
  lineId = '';
  slides: number | null = null;
  note = '';

  protected ar(): boolean {
    return this.i18n.lang() === 'ar';
  }

  ngOnInit(): void {
    this.load();
    // product lines can only be listed with master_data.manage; without it a deck is created for no particular line
    if (this.auth.hasPermission('master_data.manage')) {
      this.admin.listMaster('product-lines', false).subscribe({ next: (l) => this.lines.set(l), error: () => this.lines.set([]) });
    }
  }

  toggle(d: Deck): void {
    if (this.open()?.deck.id === d.id) {
      this.open.set(null);
      return;
    }
    this.resetUpload();
    this.show(d.id);
  }

  create(): void {
    const title = this.title.trim();
    if (!title) return;
    this.run(this.api.create(title, this.lineId || null), (d) => { this.title = ''; this.lineId = ''; this.load(); this.show(d.id); });
  }

  setActive(d: Deck): void {
    this.run(this.api.update(d.id, { active: !d.active }), () => this.refresh());
  }

  pick(event: Event): void {
    const f = (event.target as HTMLInputElement).files?.[0] ?? null;
    const known = !!f && f.type in DECK_FILE_TYPES;
    this.file.set(known ? f : null);
    this.error.set(f && !known ? 'decks.err.type' : null);
  }

  upload(): void {
    const deck = this.open()?.deck;
    const f = this.file();
    if (!deck || !f) return;
    const slides = this.slides;
    if (slides !== null && (!Number.isInteger(slides) || slides < 1 || slides > 2000)) {
      this.error.set('decks.err.slides');
      return;
    }
    this.run(
      this.files.upload('deck_version', f).pipe(
        switchMap((stored) => this.api.addVersion(deck.id, { kind: DECK_FILE_TYPES[f.type], fileId: stored.id, slideCount: slides, note: this.note.trim() || null })),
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
    this.run(this.api.deleteDraft(v.id), () => this.refresh());
  }

  download(o: DeckDetail, v: DeckVersion): void {
    const ext = v.kind === 'image' ? '' : `.${v.kind}`;
    this.files.content(v.fileId).subscribe({ next: (b) => saveBlob(b, `${o.deck.title}-v${v.versionNo}${ext}`), error: () => this.error.set('orders.err.failed') });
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
    const input = this.picker()?.nativeElement;
    if (input) input.value = '';
  }

  private refresh(): void {
    this.load();
    const o = this.open();
    if (o) this.show(o.deck.id);
  }

  private show(id: string): void {
    this.api.detail(id).subscribe({ next: (d) => this.open.set(d), error: () => this.error.set('orders.err.failed') });
  }

  private load(): void {
    this.api.list().subscribe({
      next: (d) => { this.decks.set(d); this.loaded.set(true); },
      error: () => this.error.set('orders.err.failed'),
    });
  }
}
