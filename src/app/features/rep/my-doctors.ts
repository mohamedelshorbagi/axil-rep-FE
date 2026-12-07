import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi } from '../../core/doctors/doctors.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Named, named } from '../../core/rep/rep-view';
import { RepApi } from '../../core/rep/rep.api';

const PAGE_SIZE = 20;

/** The rep's own doctors (the server scopes the list), each opening the profile where a visit can be started. */
@Component({
  selector: 'app-rep-doctors',
  imports: [FormsModule, RouterLink, Message, Paginator, Tag, TPipe],
  template: `
    <header class="page-head">
      <div><h1>{{ 'menu.myDoctors' | t }}{{ loaded() ? ' · ' + total() : '' }}</h1><p class="muted">{{ 'rep.doctors.subtitle' | t }}</p></div>
      <div class="head-actions rp-row"><input type="search" [(ngModel)]="search" (ngModelChange)="reload()" [placeholder]="'rep.doctors.search' | t" data-testid="search" /></div>
    </header>
    @if (failed()) { <p-message severity="error">{{ 'orders.err.failed' | t }}</p-message> }
    <section class="rp-card">
      @if (loaded() && items().length === 0 && !failed()) { <p class="muted" data-testid="empty">{{ 'rep.doctors.empty' | t }}</p> }
      @if (items().length > 0) {
        <div class="rp-scroll">
          <table class="rp-table">
            <thead><tr>
              <th>{{ 'rep.col.doctor' | t }}</th><th>{{ 'rep.col.specialty' | t }}</th><th>{{ 'rep.col.class' | t }}</th><th>{{ 'rep.col.clinic' | t }}</th><th>{{ 'rep.col.window' | t }}</th><th></th>
            </tr></thead>
            <tbody>
              @for (d of items(); track d.id) {
                <tr data-testid="doctor">
                  <td>
                    <a class="name" [routerLink]="['/rep/doctors', d.id]">{{ d.fullName }}</a>
                    @if (d.isPrescriber) { <p-tag severity="success" [value]="'rep.doctors.prescriber' | t" /> }
                  </td>
                  <td>{{ name(specialties(), d.specialtyId) }}</td>
                  <td>@if (name(classes(), d.classId); as c) { <p-tag severity="secondary" [value]="c" /> }</td>
                  <td>{{ d.clinicAddress }}</td>
                  <td>@if (d.visitFrom) { <bdi dir="ltr">{{ d.visitFrom }}–{{ d.visitTo }}</bdi> }</td>
                  <td class="num"><a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ doctorId: d.id, name: d.fullName }" data-testid="check-in">{{ 'rep.checkIn' | t }}</a></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
    @if (total() > pageSize) { <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" /> }
  `,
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
