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
  template: `
    <header class="page-head"><div>
      <h1>{{ (manager ? 'visits.title' : 'visits.mine') | t }}</h1><p class="muted">{{ 'visits.subtitle' | t }}</p>
    </div></header>
    <div class="bar">
      @if (manager) {
        <select [(ngModel)]="filters.repId" (ngModelChange)="reload()" data-testid="rep">
          <option value="">{{ 'checkIns.anyRep' | t }}</option>@for (r of reps(); track r.id) { <option [value]="r.id">{{ r.fullName }}</option> }
        </select>
      }
      <select [(ngModel)]="filters.status" (ngModelChange)="reload()" data-testid="status">
        <option value="">{{ 'visits.anyStatus' | t }}</option>
        <option value="checked_in">{{ 'visits.status.checked_in' | t }}</option>
        <option value="completed">{{ 'visits.status.completed' | t }}</option>
      </select>
      <label><span class="muted">{{ 'checkIns.from' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="filters.from" (ngModelChange)="reload()" /></label>
      <label><span class="muted">{{ 'checkIns.to' | t }}</span> <input type="date" dir="ltr" [(ngModel)]="filters.to" (ngModelChange)="reload()" /></label>
      <label class="check"><input type="checkbox" [(ngModel)]="filters.flaggedOnly" (ngModelChange)="reload()" /> {{ 'checkIns.flaggedOnly' | t }}</label>
    </div>
    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (loaded() && items().length === 0 && !failed()) { <p class="muted" data-testid="empty">{{ 'visits.empty' | t }}</p> }
    @if (items().length > 0) {
      <div class="scroll">
        <table class="tbl">
          <thead><tr>
            <th>{{ 'visits.time' | t }}</th>@if (manager) { <th>{{ 'checkIns.rep' | t }}</th> }<th>{{ 'visits.visited' | t }}</th>
            <th>{{ 'visits.statusCol' | t }}</th><th>{{ 'visits.checkIn' | t }}</th><th></th>
          </tr></thead>
          <tbody>
            @for (v of items(); track v.id) {
              <tr data-testid="visit" [class.flagged]="flagged(v)">
                <td><bdi dir="ltr">{{ v.createdAt | date: 'short' }}</bdi></td>
                @if (manager) { <td>{{ v.repName }}</td> }
                <td>{{ v.doctorName ?? v.pharmacyName }}</td>
                <td>{{ 'visits.status.' + v.status | t }}</td>
                <td>
                  <a [href]="mapUrl(v)" target="_blank" rel="noopener" data-testid="map-link">{{ 'visits.map' | t }}</a>
                  @if (v.distanceM !== null) { · {{ v.distanceM | number: '1.0-0' }} {{ 'checkIns.meters' | t }} }
                  @if (!v.withinZone) { <p-tag severity="warn" [value]="'visits.far' | t" data-testid="far" /> }
                  @if (v.mockLocation) { <p-tag severity="danger" [value]="'checkIns.mock' | t" data-testid="mock" /> }
                  @if (v.reason) { <div class="muted">{{ v.reason }}</div> }
                </td>
                <td><button type="button" class="link" (click)="toggle(v)" data-testid="open">{{ (open()?.visit?.id === v.id ? 'visits.close' : 'visits.details') | t }}</button></td>
              </tr>
              @if (open(); as d) {
                @if (d.visit.id === v.id) {
                  <tr><td [attr.colspan]="manager ? 6 : 5" class="detail" data-testid="detail">
                    <h3>{{ 'visits.report' | t }}</h3>
                    @if (d.report; as r) {
                      <p>{{ r.notes || '—' }}</p>
                      @if (r.nextAction) { <p><b>{{ 'visits.nextAction' | t }}:</b> {{ r.nextAction }}</p> }
                      @if (r.nextVisitDate) { <p><b>{{ 'visits.nextVisit' | t }}:</b>&ngsp;<bdi dir="ltr">{{ r.nextVisitDate }}</bdi></p> }
                    } @else { <p class="muted">{{ 'visits.noReport' | t }}</p> }
                    @if (d.samples.length) {
                      <h3>{{ 'visits.samples' | t }}</h3>
                      <ul>@for (s of d.samples; track s.id) { <li data-testid="sample">{{ ar() ? s.nameAr : s.nameEn }} × {{ s.units }}</li> }</ul>
                    }
                    @for (n of d.voiceNotes; track n.id) {
                      <p><button type="button" class="link" (click)="download(n.fileId, 'voice-note-' + ($index + 1))" data-testid="voice">{{ 'visits.voiceNote' | t }} {{ $index + 1 }}</button>
                        @if (n.durationS !== null) { <span class="muted">· <bdi dir="ltr">{{ n.durationS }} s</bdi></span> }</p>
                    }
                    @if (d.visit.signatureFileId; as sig) {
                      <p><button type="button" class="link" (click)="download(sig, 'signature')" data-testid="signature">{{ 'visits.signature' | t }}</button></p>
                    }
                  </td></tr>
                }
              }
            }
          </tbody>
        </table>
      </div>
      <p-paginator [first]="first()" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="page($event)" />
    }
  `,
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
