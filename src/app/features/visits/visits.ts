import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../core/auth/auth.service';
import { FilesApi, saveBlob } from '../../core/files/files.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { RepOption, Visit, VisitDetail, VisitFilters, VisitsApi, addReps, isFlagged, visitMapUrl } from '../../core/visits/visits.api';

const PAGE_SIZE = 20;

/** Visit monitoring for managers; a rep sees the same screen with only their own visits (the server scopes it). */
@Component({
  selector: 'app-visits',
  imports: [FormsModule, DatePipe, DecimalPipe, Message, Paginator, Tag, TPipe],
  templateUrl: './visits.html',
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; margin-block-end: 0.75rem; }
    .check { display: inline-flex; gap: 0.35rem; align-items: center; }
    .scroll { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; }
    .tbl th, .tbl td { padding: 0.5rem 0.6rem; text-align: start; border-bottom: 1px solid var(--p-content-border-color, #ddd); }
    .link { background: none; border: 0; padding: 0; cursor: pointer; color: var(--p-primary-color, #2563eb); }
    .flagged { background: color-mix(in srgb, var(--p-amber-500, #f59e0b) 14%, transparent); }
    .detail h3 { margin: 0.25rem 0; font-size: 0.95rem; }
  `,
})
export class Visits implements OnInit {
  private readonly api = inject(VisitsApi);
  private readonly files = inject(FilesApi);
  private readonly i18n = inject(I18nService);
  /** Only chooses what to show; the server decides which visits come back. */
  protected readonly manager = inject(AuthService).hasPermission('field.manage');
  protected readonly pageSize = PAGE_SIZE;
  protected readonly flagged = isFlagged;
  protected readonly mapUrl = visitMapUrl;
  protected readonly items = signal<Visit[]>([]);
  protected readonly open = signal<VisitDetail | null>(null);
  protected readonly reps = signal<RepOption[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  filters: VisitFilters = { status: '', repId: '', from: '', to: '', flaggedOnly: false };
  private request = 0;
  private detailRequest = 0;

  protected ar(): boolean {
    return this.i18n.lang() === 'ar';
  }

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  toggle(v: Visit): void {
    const mine = ++this.detailRequest;
    if (this.open()?.visit.id === v.id) {
      this.open.set(null);
      return;
    }
    this.api.detail(v.id).subscribe({
      next: (d) => { if (mine === this.detailRequest) { this.open.set(d); this.failed.set(false); } },
      error: () => this.failed.set(true),
    });
  }

  download(fileId: string, name: string): void {
    this.files.content(fileId).subscribe({ next: (b) => saveBlob(b, name), error: () => this.failed.set(true) });
  }

  private load(): void {
    const mine = ++this.request;
    this.api.list(this.filters, this.first(), PAGE_SIZE).subscribe({
      next: (r) => {
        if (mine !== this.request) return;
        this.items.set(r.items); this.open.set(null); this.total.set(r.total); this.loaded.set(true); this.failed.set(false);
        this.reps.update((known) => addReps(known, r.items));
      },
      error: () => { if (mine === this.request) this.failed.set(true); },
    });
  }
}
