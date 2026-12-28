import { Columns } from '../../../shared/columns/columns';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi } from '../../../core/doctors/doctors.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { Named, named } from '../../../core/rep/rep-view';
import { RepApi } from '../../../core/rep/rep.api';

const PAGE_SIZE = 20;

/** The rep's own doctors (the server scopes the list), each opening the profile where a visit can be started. */
@Component({
  selector: 'app-rep-doctors',
  imports: [FormsModule, RouterLink, Paginator, Tag, TPipe, EmptyState, ErrorState, Skeleton, Columns],
  templateUrl: './my-doctors.html',
})
export class RepDoctors implements OnInit {
  private readonly api = inject(DoctorsApi);
  private readonly rep = inject(RepApi);
  private readonly i18n = inject(I18nService);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<Doctor[]>([]);
  protected readonly specialties = signal<Named[]>([]);
  protected readonly classes = signal<Named[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected search = '';

  ngOnInit(): void {
    this.rep.names('specialties').subscribe({ next: (x) => this.specialties.set(x), error: () => undefined });
    this.rep.names('classes').subscribe({ next: (x) => this.classes.set(x), error: () => undefined });
    this.load();
  }

  reload(): void { this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }
  protected name(list: Named[], id: string | null): string { return named(list, id, this.i18n.lang()); }

  private load(): void {
    const filters = { search: this.search, areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
    this.api.list(filters, this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.failed.set(false); },
      error: () => { this.failed.set(true); this.loaded.set(true); },
    });
  }
}
