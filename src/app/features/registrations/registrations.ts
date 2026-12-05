import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { RadioButton } from 'primeng/radiobutton';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import {
  PharmacyMatch,
  RegistrationDetail,
  RegistrationDocument,
  RegistrationListItem,
  RegistrationStatus,
  RegistrationsApi,
} from '../../core/registrations/registrations.api';
import { adminErrorKey, serverMessage } from '../admin/user-form';

const PAGE_SIZE = 20;
/** The server's default minimum (company setting validation.rejection_reason_min_chars). The server stays the judge. */
export const REASON_MIN = 10;
const CODE_PATTERN = /^[A-Za-z0-9._-]{1,40}$/;

export function validateReason(reason: string): string | null {
  const r = reason.trim();
  if (r.length < REASON_MIN) return 'registrations.err.reasonShort';
  if (r.length > 500) return 'registrations.err.reasonLong';
  return null;
}

export function validateNewCode(code: string): string | null {
  return !code.trim() || CODE_PATTERN.test(code.trim()) ? null : 'registrations.err.code';
}

/** W-17: pharmacy registration requests for tele sales and admins. */
@Component({
  selector: 'app-registrations',
  imports: [FormsModule, Button, Dialog, InputText, Message, Paginator, RadioButton, Select, Tag, Textarea, ToggleSwitch, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'registrations.title' | t }}</h1>
        <p class="muted">{{ 'registrations.subtitle' | t }}</p>
      </div>
    </header>

    <div class="filters">
      <p-select [options]="statusOptions()" optionLabel="label" optionValue="value" [(ngModel)]="status" (ngModelChange)="reload()" appendTo="body" [ariaLabel]="'registrations.status' | t" data-testid="status-filter" />
      <input pInputText type="search" [(ngModel)]="search" (keyup.enter)="reload()" [placeholder]="'registrations.search' | t" data-testid="search" />
      <p-button severity="secondary" [label]="'common.search' | t" (onClick)="reload()" />
    </div>

    @if (notice(); as n) {
      <p-message [severity]="n.severity" [closable]="true" (onClose)="notice.set(null)" data-testid="notice">{{ n.text }}</p-message>
    }

    <table class="grid">
      <thead>
        <tr>
          <th>{{ 'registrations.submitted' | t }}</th>
          <th>{{ 'registrations.pharmacy' | t }}</th>
          <th>{{ 'registrations.phone' | t }}</th>
          <th>{{ 'registrations.status' | t }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (it of items(); track it.request.id) {
          <tr data-testid="reg-row">
            <td class="ltr">{{ date(it.request.createdAt) }}</td>
            <td>
              {{ it.request.name || it.request.requestedCode }}
              @if (it.request.requestedCode) { <p-tag severity="info" [value]="'registrations.existingCode' | t" /> }
              @if (it.possibleMatch) { <p-tag severity="warn" [value]="'registrations.possibleMatch' | t" data-testid="match-chip" /> }
            </td>
            <td class="ltr">{{ it.request.phone }}</td>
            <td><p-tag [severity]="severity(it.request.status)" [value]="'registrations.st.' + it.request.status | t" /></td>
            <td class="row-actions"><p-button severity="secondary" [text]="true" [label]="'registrations.review' | t" (onClick)="open(it)" data-testid="open" /></td>
          </tr>
        } @empty {
          <tr><td colspan="5" class="muted">{{ 'registrations.empty' | t }}</td></tr>
        }
      </tbody>
    </table>
    <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="page($event)" />

    <p-dialog [visible]="detail() !== null" (visibleChange)="$event ? null : closeDetail()" [modal]="true" [style]="{ width: '52rem', maxWidth: '95vw' }" [header]="'registrations.details' | t">
      @if (detail(); as d) {
        <div class="detail" data-testid="detail">
          <dl>
            <dt>{{ 'registrations.pharmacy' | t }}</dt><dd>{{ d.request.name || '—' }}</dd>
            <dt>{{ 'registrations.owner' | t }}</dt><dd>{{ d.request.ownerName || '—' }}</dd>
            <dt>{{ 'registrations.phone' | t }}</dt><dd class="ltr">{{ d.request.phone }}</dd>
            <dt>{{ 'registrations.license' | t }}</dt><dd class="ltr">{{ d.request.licenseNo || '—' }}</dd>
            <dt>{{ 'registrations.commercial' | t }}</dt><dd class="ltr">{{ d.request.commercialRegister || '—' }}</dd>
            <dt>{{ 'registrations.tax' | t }}</dt><dd class="ltr">{{ d.request.taxNo || '—' }}</dd>
            <dt>{{ 'registrations.address' | t }}</dt><dd>{{ d.request.address || '—' }}</dd>
            <dt>{{ 'registrations.location' | t }}</dt>
            <dd>
              @if (d.request.latitude !== null && d.request.longitude !== null) {
                <a [href]="mapUrl(d)" target="_blank" rel="noopener" class="ltr" data-testid="map-link">{{ d.request.latitude }}, {{ d.request.longitude }}</a>
              } @else { — }
            </dd>
          </dl>

          @if (d.requestedPharmacy; as rp) {
            <p-message severity="info" data-testid="requested">{{ 'registrations.requestedCode' | t }}: <b class="ltr">{{ rp.systemCode }}</b> · {{ rp.name }}</p-message>
          }

          <h3>{{ 'registrations.documents' | t }}</h3>
          @if (d.request.documents.length) {
            <div class="docs">
              @for (doc of d.request.documents; track doc.id) {
                <p-button severity="secondary" icon="pi pi-file" [label]="docLabel(doc)" (onClick)="openDocument(d, doc)" data-testid="doc" />
              }
            </div>
          } @else { <p class="muted">{{ 'registrations.noDocuments' | t }}</p> }

          @if (d.request.status === 'pending') {
            @if (!d.request.requestedCode) {
              <h3>{{ 'registrations.matches' | t }}</h3>
              @if (d.matches.length) {
                <p class="muted">{{ 'registrations.matchesHint' | t }}</p>
                @for (m of d.matches; track m.id) {
                  <div class="match" data-testid="match">
                    <p-radiobutton name="target" [value]="m.id" [(ngModel)]="target" [inputId]="'m-' + m.id" />
                    <label [for]="'m-' + m.id"><b class="ltr">{{ m.systemCode }}</b> · {{ m.name }}
                      @if (m.phone) { · <span class="ltr">{{ m.phone }}</span> }
                      @for (on of m.matchedOn; track on) { <p-tag severity="warn" [value]="'registrations.on.' + on | t" /> }
                    </label>
                  </div>
                }
              } @else { <p class="muted" data-testid="no-matches">{{ 'registrations.noMatches' | t }}</p> }
              <div class="match">
                <p-radiobutton name="target" value="" [(ngModel)]="target" inputId="m-new" />
                <label for="m-new">{{ 'registrations.createNew' | t }}</label>
              </div>
              @if (target === '') {
                <label for="newCode">{{ 'registrations.newCode' | t }}</label>
                <input pInputText id="newCode" class="ltr" [(ngModel)]="newCode" [placeholder]="'registrations.newCodeHint' | t" data-testid="new-code" />
                @if (codeError(); as e) { <small class="err" data-testid="err-code">{{ e | t }}</small> }
              }
            }
            @if (actionError()) { <p-message severity="error" data-testid="action-error">{{ actionError() }}</p-message> }
            <div class="dialog-actions">
              <p-button severity="danger" [outlined]="true" [label]="'registrations.reject' | t" (onClick)="openReject()" data-testid="reject" />
              <p-button [label]="'registrations.accept' | t" [loading]="busy()" (onClick)="accept(d)" data-testid="accept" />
            </div>
          } @else {
            <p-message [severity]="d.request.status === 'approved' ? 'success' : 'warn'" data-testid="decided">
              {{ 'registrations.st.' + d.request.status | t }}@if (d.request.reason) { : {{ d.request.reason }} }
            </p-message>
          }
        </div>
      }
    </p-dialog>

    <p-dialog [visible]="rejectOpen()" (visibleChange)="rejectOpen.set($event)" [modal]="true" [style]="{ width: '32rem', maxWidth: '95vw' }" [header]="'registrations.rejectTitle' | t">
      <form class="form" (ngSubmit)="reject()" novalidate data-testid="reject-form">
        <label for="reason">{{ 'registrations.reason' | t }}</label>
        <textarea pTextarea id="reason" name="reason" rows="4" [(ngModel)]="reason" [fluid]="true" [placeholder]="'registrations.reasonHint' | t" data-testid="reason"></textarea>
        @if (reasonError(); as e) { <small class="err" data-testid="err-reason">{{ e | t }}</small> }
        <div class="check">
          <p-toggleswitch inputId="sms" name="sms" [(ngModel)]="sendSms" data-testid="sms-switch" />
          <label for="sms">{{ 'registrations.sendSms' | t }}</label>
        </div>
        @if (actionError()) { <p-message severity="error" data-testid="reject-error">{{ actionError() }}</p-message> }
        <div class="dialog-actions">
          <p-button severity="secondary" type="button" [label]="'common.cancel' | t" (onClick)="rejectOpen.set(false)" />
          <p-button severity="danger" type="submit" [label]="'registrations.rejectAndNotify' | t" [loading]="busy()" data-testid="confirm-reject" />
        </div>
      </form>
    </p-dialog>
  `,
  styleUrl: '../admin/admin.scss',
  styles: `
    dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.35rem 1rem; margin: 0; }
    dt { color: var(--p-text-muted-color, #6b7280); }
    dd { margin: 0; }
    h3 { margin-block: 1rem 0.5rem; font-size: 1rem; }
    .docs { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .match { display: flex; align-items: center; gap: 0.5rem; padding-block: 0.25rem; }
    .detail { display: flex; flex-direction: column; }
  `,
})
export class Registrations implements OnInit {
  private readonly api = inject(RegistrationsApi);
  private readonly i18n = inject(I18nService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<RegistrationListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly notice = signal<{ severity: 'success' | 'error' | 'warn'; text: string } | null>(null);
  protected readonly detail = signal<RegistrationDetail | null>(null);
  protected readonly rejectOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly reasonError = signal<string | null>(null);
  protected readonly codeError = signal<string | null>(null);
  protected status: RegistrationStatus | '' = 'pending';
  protected search = '';
  /** The pharmacy chosen for linking; an empty string means "create a new pharmacy". */
  protected target = '';
  protected newCode = '';
  protected reason = '';
  protected sendSms = false;

  protected statusOptions = () => [
    { label: this.i18n.t('registrations.st.pending'), value: 'pending' },
    { label: this.i18n.t('registrations.st.approved'), value: 'approved' },
    { label: this.i18n.t('registrations.st.rejected'), value: 'rejected' },
    { label: this.i18n.t('registrations.st.all'), value: '' },
  ];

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

  protected date(iso: string): string {
    return iso.slice(0, 16).replace('T', ' ');
  }

  protected severity(s: RegistrationStatus): 'warn' | 'success' | 'danger' {
    return s === 'pending' ? 'warn' : s === 'approved' ? 'success' : 'danger';
  }

  protected docLabel(d: RegistrationDocument): string {
    return `${this.i18n.t('registrations.doc.' + d.kind)}${d.fileName ? ' · ' + d.fileName : ''}`;
  }

  protected mapUrl(d: RegistrationDetail): string {
    const { latitude: lat, longitude: lon } = d.request;
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
  }

  protected open(it: RegistrationListItem): void {
    this.actionError.set(null);
    this.api.detail(it.request.id).subscribe({
      next: (d) => this.show(d),
      error: (e) => this.notice.set({ severity: 'error', text: this.errorText(e) }),
    });
  }

  protected closeDetail(): void {
    this.detail.set(null);
  }

  /** The suggestion with the most matching fields is preselected so a clear duplicate is one click. */
  private show(d: RegistrationDetail): void {
    this.detail.set(d);
    this.newCode = '';
    this.codeError.set(null);
    const best = [...d.matches].sort((a, b) => b.matchedOn.length - a.matchedOn.length)[0] as PharmacyMatch | undefined;
    this.target = best && best.matchedOn.length >= 2 ? best.id : '';
  }

  protected openDocument(d: RegistrationDetail, doc: RegistrationDocument): void {
    this.api.document(d.request.id, doc.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e) => this.actionError.set(this.errorText(e)),
    });
  }

  protected accept(d: RegistrationDetail): void {
    this.actionError.set(null);
    let body: { pharmacyId?: string | null; newCode?: string | null } = {};
    if (!d.request.requestedCode) {
      if (this.target) body = { pharmacyId: this.target };
      else {
        const err = validateNewCode(this.newCode);
        this.codeError.set(err);
        if (err) return;
        body = { newCode: this.newCode.trim() || null };
      }
    }
    this.busy.set(true);
    this.api.accept(d.request.id, body).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.detail.set(null);
        this.notice.set({
          severity: r.passwordLinkSent ? 'success' : 'warn',
          text: this.i18n.t(r.passwordLinkSent ? 'registrations.accepted' : 'registrations.acceptedNoSms').replace('{code}', r.systemCode),
        });
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.actionError.set(this.errorText(e));
      },
    });
  }

  protected openReject(): void {
    this.reason = '';
    this.sendSms = false;
    this.reasonError.set(null);
    this.actionError.set(null);
    this.rejectOpen.set(true);
  }

  protected reject(): void {
    const d = this.detail();
    if (!d) return;
    const err = validateReason(this.reason);
    this.reasonError.set(err);
    if (err) return;
    this.busy.set(true);
    this.api.reject(d.request.id, this.reason.trim(), this.sendSms).subscribe({
      next: () => {
        this.busy.set(false);
        this.rejectOpen.set(false);
        this.detail.set(null);
        this.notice.set({ severity: 'success', text: this.i18n.t('registrations.rejected') });
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.actionError.set(this.errorText(e));
      },
    });
  }

  private load(): void {
    this.api.list({ status: this.status, search: this.search, skip: this.first(), take: PAGE_SIZE }).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
      },
      error: (e) => this.notice.set({ severity: 'error', text: this.errorText(e) }),
    });
  }

  private errorText(e: unknown): string {
    if (e instanceof HttpErrorResponse && (e.status === 409 || e.status === 400)) {
      const m = (e.error as { error?: unknown } | null)?.error;
      if (typeof m === 'string') return m;
    }
    return serverMessage(e) ?? this.i18n.t(adminErrorKey(e));
  }
}
