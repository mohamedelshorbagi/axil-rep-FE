import { Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Button } from 'primeng/button';
import { FilesApi, saveBlob } from '../../core/files/files.api';
import { TPipe } from '../../core/i18n/t.pipe';
import { ManifestItem, RepApi, UsageEvent } from '../../core/rep/rep.api';

/** File types the browser shows itself. The type is set here, never taken from the download. */
const SHOWN: Readonly<Record<string, string>> = { pdf: 'application/pdf', image: 'image/png' };

/**
 * Shows a published presentation to the doctor and times each slide. During a visit the times are sent to the
 * server when the presentation is closed; opened outside a visit, nothing is recorded.
 */
@Component({
  selector: 'app-deck-player',
  imports: [Button, TPipe],
  template: `
    <div class="back" role="dialog" aria-modal="true" [attr.aria-label]="deck().title">
      <div class="top">
        <strong>{{ deck().title }}</strong>
        <span class="rp-end"></span>
        <bdi dir="ltr" data-testid="slide-no">{{ slide() }}@if (deck().slideCount) { / {{ deck().slideCount }} }</bdi>
        <p-button size="small" severity="secondary" [label]="'rep.player.close' | t" (onClick)="close()" data-testid="close-player" />
      </div>
      <div class="stage">
        @if (failed()) { <p>{{ 'orders.err.failed' | t }}</p> }
        @else if (pdf(); as url) {
          @for (n of [slide()]; track n) { <iframe [src]="url" [title]="deck().title" data-testid="pdf"></iframe> }
        } @else if (image(); as src) {
          <img [src]="src" [alt]="deck().title" />
        } @else if (deck().kind === 'pptx') {
          <div class="note"><p>{{ 'rep.player.cannotShow' | t }}</p>
            <p-button [label]="'rep.player.download' | t" [disabled]="!blob" (onClick)="download()" /></div>
        }
      </div>
      <div class="top">
        <p-button severity="secondary" [label]="'rep.player.previous' | t" [disabled]="slide() === 1" (onClick)="go(-1)" data-testid="prev" />
        <span class="rp-end"></span>
        <p-button [label]="'rep.player.next' | t" [disabled]="last()" (onClick)="go(1)" data-testid="next" />
      </div>
    </div>
  `,
  styles: `
    .back { position: fixed; inset: 0; z-index: 1200; background: var(--surf); display: grid; grid-template-rows: auto 1fr auto; gap: 0.5rem; padding: 0.75rem; }
    .top { display: flex; align-items: center; gap: 0.75rem; }
    .stage { min-block-size: 0; display: grid; place-items: center; background: var(--canvas); border-radius: 12px; overflow: hidden; }
    iframe { inline-size: 100%; block-size: 100%; border: 0; }
    img { max-inline-size: 100%; max-block-size: 100%; }
    .note { text-align: center; padding: 1rem; }
  `,
})
export class DeckPlayer implements OnInit, OnDestroy {
  readonly deck = input.required<ManifestItem>();
  readonly visitId = input<string | null>(null);
  readonly closed = output<void>();
  private readonly files = inject(FilesApi);
  private readonly api = inject(RepApi);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly slide = signal(1);
  protected readonly failed = signal(false);
  private readonly url = signal<string | null>(null);
  protected blob: Blob | null = null;
  protected readonly last = computed(() => !!this.deck().slideCount && this.slide() >= this.deck().slideCount!);
  protected readonly pdf = computed<SafeResourceUrl | null>(() => {
    const u = this.url();
    // a blob address made here from bytes typed as PDF
    return u && this.deck().kind === 'pdf' ? this.sanitizer.bypassSecurityTrustResourceUrl(`${u}#page=${this.slide()}&toolbar=0`) : null;
  });
  protected readonly image = computed(() => (this.deck().kind === 'image' ? this.url() : null));
  private since = Date.now();
  private readonly events: UsageEvent[] = [];

  ngOnInit(): void {
    this.since = Date.now();
    this.files.content(this.deck().fileId).subscribe({
      next: (b) => {
        const type = SHOWN[this.deck().kind];
        this.blob = new Blob([b], { type: type ?? 'application/octet-stream' });
        if (type) this.url.set(URL.createObjectURL(this.blob));
      },
      error: () => this.failed.set(true),
    });
  }

  go(step: number): void {
    this.record();
    this.slide.update((n) => Math.max(1, n + step));
  }

  close(): void {
    this.record();
    if (this.events.length > 0) {
      // the upload carries its own ids, so the server ignores a repeat; a failure only loses the timing figures
      this.api.uploadUsage(this.events.splice(0)).subscribe({ error: () => {} });
    }
    this.closed.emit();
  }

  download(): void { if (this.blob) saveBlob(this.blob, `${this.deck().title}.pptx`); }

  ngOnDestroy(): void { const u = this.url(); if (u) URL.revokeObjectURL(u); }

  private record(): void {
    const visitId = this.visitId();
    const seconds = Math.round((Date.now() - this.since) / 1000);
    const shownAt = new Date(this.since).toISOString();
    this.since = Date.now();
    if (!visitId || seconds < 1) return;
    this.events.push({ clientEventId: crypto.randomUUID(), visitId, deckVersionId: this.deck().versionId, slideNo: this.slide(), seconds: Math.min(seconds, 3600), shownAt });
  }
}
