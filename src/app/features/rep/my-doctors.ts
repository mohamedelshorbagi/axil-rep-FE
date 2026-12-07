import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi } from '../../core/doctors/doctors.api';
import { TPipe } from '../../core/i18n/t.pipe';

const PAGE_SIZE = 20;

/** The rep's own doctors (the server scopes the list), each opening the profile where a visit can be started. */
@Component({
  selector: 'app-rep-doctors',
  imports: [FormsModule, RouterLink, Message, Paginator, Tag, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'menu.myDoctors' | t }}</h1><p class="muted">{{ 'rep.doctors.subtitle' | t }}</p></div></header>
    <div class="rp-row">
      <input type="search" [(ngModel)]="search" (ngModelChange)="reload()" [placeholder]="'rep.doctors.search' | t" data-testid="search" />
    </div>
    @if (failed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !failed()) { <p class="muted" data-testid="empty">{{ 'rep.doctors.empty' | t }}</p> }
    @for (d of items(); track d.id) {
      <section class="rp-panel" data-testid="doctor">
        <div class="rp-row">
          <a [routerLink]="['/rep/doctors', d.id]"><strong>{{ d.fullName }}</strong></a>
          @if (d.isPrescriber) { <p-tag severity="success" [value]="'rep.doctors.prescriber' | t" /> }
          <span class="muted">{{ d.clinicAddress }}</span>
          <span class="rp-end"></span>
          <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ doctorId: d.id, name: d.fullName }" data-testid="check-in">{{ 'rep.checkIn' | t }}</a>
        </div>
      </section>
    }
    @if (total() > pageSize) { <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" /> }
  `,
})
export class RepDoctors implements OnInit {
  private readonly api = inject(DoctorsApi);
  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<Doctor[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected search = '';

  ngOnInit(): void { this.load(); }
  reload(): void { this.first.set(0); this.load(); }
  page(e: PaginatorState): void { this.first.set(e.first ?? 0); this.load(); }

  private load(): void {
    const filters = { search: this.search, areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
    this.api.list(filters, this.first(), PAGE_SIZE).subscribe({
      next: (p) => { this.items.set(p.items); this.total.set(p.total); this.loaded.set(true); this.failed.set(false); },
      error: () => { this.failed.set(true); this.loaded.set(true); },
    });
  }
}
