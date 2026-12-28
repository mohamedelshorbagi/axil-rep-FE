import { Icon } from '../../../shared/icon/icon';
import { Drawer } from 'primeng/drawer';
import { Columns } from '../../../shared/columns/columns';
import { SavedFilters } from '../../../shared/saved-filters/saved-filters';
import { FilterField } from '../../../shared/saved-filters/saved-filters';
import { StatusChip } from '../../../shared/status/status';
import { EmptyState } from '../../../shared/state/state';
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
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import {
  PharmacyMatch,
  RegistrationDetail,
  RegistrationDocument,
  RegistrationListItem,
  RegistrationStatus,
  RegistrationsApi,
} from '../../../core/registrations/registrations.api';
import { adminErrorKey, serverMessage } from '../../admin/user-form';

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
  imports: [FormsModule, Button, Dialog, InputText, Message, Paginator, RadioButton, Select, Tag, Textarea, ToggleSwitch, TPipe, EmptyState, StatusChip, SavedFilters, Columns, Drawer, Icon],
  templateUrl: './registrations.html',
  styleUrls: ['../../admin/admin.scss', './registrations.scss'],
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

  protected readonly filterTarget = this;
  protected readonly savedFields: FilterField[] = [
    { key: 'search', label: 'common.search' },
    { key: 'status', label: 'registrations.status', text: (v: unknown) => this.statusOptions().find((o) => o.value === v)?.label },
  ];

  protected drawerSide(): 'left' | 'right' {
    return this.i18n.lang() === 'ar' ? 'left' : 'right';
  }
}
