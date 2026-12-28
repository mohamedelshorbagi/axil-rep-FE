import { Columns } from '../../../shared/columns/columns';
import { SavedFilters } from '../../../shared/saved-filters/saved-filters';
import { FilterField } from '../../../shared/saved-filters/saved-filters';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { AuthService } from '../../../core/auth/auth.service';
import { FilesApi, saveBlob } from '../../../core/files/files.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { RepOption, Visit, VisitDetail, VisitFilters, VisitsApi, addReps, isFlagged, visitMapUrl } from '../../../core/visits/visits.api';

const PAGE_SIZE = 20;

/** Visit monitoring for managers; a rep sees the same screen with only their own visits (the server scopes it). */
@Component({
  selector: 'app-visits',
  imports: [FormsModule, DatePipe, DecimalPipe, Paginator, Tag, TPipe, EmptyState, ErrorState, Skeleton, SavedFilters, Columns],
  templateUrl: './visits.html',
  styleUrl: './visits.scss',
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

  protected readonly savedFields: FilterField[] = [
    { key: 'repId', label: 'checkIns.anyRep', text: (v: unknown) => this.reps().find((r) => r.id === v)?.fullName },
    { key: 'status', label: 'visits.anyStatus', text: (v: unknown) => this.i18n.t('visits.status.' + v) },
    { key: 'from', label: 'checkIns.from' },
    { key: 'to', label: 'checkIns.to' },
    { key: 'flaggedOnly', label: 'checkIns.flaggedOnly' },
  ];
}
