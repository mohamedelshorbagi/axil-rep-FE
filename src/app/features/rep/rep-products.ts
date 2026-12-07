import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Message } from 'primeng/message';
import { Button } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { Product } from '../../core/catalog/catalog.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { ManifestItem, RepApi } from '../../core/rep/rep.api';
import { DeckPlayer } from './deck-player';

/** Product information a rep looks up in front of a doctor, with the published presentations of its line. */
@Component({
  selector: 'app-rep-products',
  imports: [FormsModule, Button, Message, Tag, TPipe, DeckPlayer],
  template: `
    <header class="page-head"><div><h1>{{ 'menu.products' | t }}</h1><p class="muted">{{ 'rep.products.subtitle' | t }}</p></div></header>
    <div class="rp-row">
      <input type="search" [(ngModel)]="search" (ngModelChange)="load()" [placeholder]="'rep.products.search' | t" data-testid="search" />
    </div>
    @if (failed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }
    @for (p of items(); track p.id) {
      <section class="rp-panel" data-testid="product">
        <div class="rp-row">
          <button type="button" class="name" [attr.aria-expanded]="open() === p.id" (click)="open.set(open() === p.id ? null : p.id)" data-testid="toggle">{{ text(p.nameEn, p.nameAr) }}</button>
          <span class="muted">{{ p.dose }} · {{ p.pack }}</span>
          <span class="rp-end"></span>
          @if (p.preOrder) { <p-tag severity="warn" [value]="'rep.products.preorder' | t" /> }
          <span><span class="muted">{{ 'rep.products.publicPrice' | t }}:</span> <bdi dir="ltr">{{ p.publicPrice.toFixed(2) }}</bdi></span>
        </div>
        @if (open() === p.id) {
          <div data-testid="details">
            @for (part of parts(p); track part.key) { <p><span class="muted">{{ part.key | t }}:</span> {{ part.value }}</p> }
            @for (d of decksFor(p); track d.versionId) {
              <div class="rp-line"><strong>{{ d.title }}</strong><span class="rp-end"></span><p-button size="small" [label]="'rep.visit.show' | t" (onClick)="playing.set(d)" /></div>
            }
          </div>
        }
      </section>
    } @empty { <p class="muted">{{ 'rep.products.empty' | t }}</p> }
    @if (playing(); as d) { <app-deck-player [deck]="d" (closed)="playing.set(null)" /> }
  `,
  styles: `.name { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: inherit; cursor: pointer; }`,
})
export class RepProducts implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
  protected readonly items = signal<Product[]>([]);
  protected readonly decks = signal<ManifestItem[]>([]);
  protected readonly open = signal<string | null>(null);
  protected readonly playing = signal<ManifestItem | null>(null);
  protected readonly failed = signal(false);
  protected search = '';

  ngOnInit(): void {
    this.load();
    this.api.manifest().subscribe({ next: (m) => this.decks.set(m), error: () => this.decks.set([]) });
  }

  load(): void {
    this.api.products(this.search).subscribe({ next: (p) => { this.items.set(p.items); this.failed.set(false); }, error: () => this.failed.set(true) });
  }

  protected text(en: string | null, ar: string | null): string { return (this.i18n.lang() === 'ar' ? ar || en : en) ?? ''; }
  protected decksFor(p: Product): ManifestItem[] { return this.decks().filter((d) => d.lineId === p.lineId); }
  protected parts(p: Product): { key: string; value: string }[] {
    return [
      { key: 'rep.products.about', value: this.text(p.descriptionEn, p.descriptionAr) },
      { key: 'rep.products.use', value: this.text(p.useEn, p.useAr) },
      { key: 'rep.products.howTo', value: this.text(p.howToEn, p.howToAr) },
      { key: 'rep.products.storage', value: this.text(p.storageEn, p.storageAr) },
    ].filter((x) => x.value);
  }
}
