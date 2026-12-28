import { Icon } from '../../../shared/icon/icon';
import { Columns } from '../../../shared/columns/columns';
import { SavedFilters } from '../../../shared/saved-filters/saved-filters';
import { FilterField } from '../../../shared/saved-filters/saved-filters';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { MultiSelect } from 'primeng/multiselect';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { concat, last, Observable } from 'rxjs';
import { AdminApi, RoleInfo, Scope, UserForm, UserSummary } from '../../../core/admin/admin.api';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage, validateUser } from '../user-form';

const PAGE_SIZE = 20;
const GLOBAL: Scope = { type: 'global', ref: null };

/** W-31: users and roles. Table, add/edit dialog, activate/deactivate, send password link. */
@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, Button, Checkbox, Dialog, InputText, Message, MultiSelect, Paginator, Select, Tag, TPipe, SavedFilters, Columns, Icon],
  templateUrl: './users.html',
  styleUrl: '../admin.scss',
})
export class AdminUsers implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly users = signal<UserSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly loading = signal(false);
  protected readonly roles = signal<RoleInfo[]>([]);
  protected readonly managers = signal<UserSummary[]>([]);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  protected search = '';
  protected status: boolean | null = null;
  protected readonly statusOptions = computed(() => [
    { label: this.i18n.t('users.all'), value: null },
    { label: this.i18n.t('users.active'), value: true },
    { label: this.i18n.t('users.inactive'), value: false },
  ]);
  protected readonly localeOptions = [
    { label: 'English', value: 'en' },
    { label: 'العربية', value: 'ar' },
  ];
  protected readonly roleLabelField = computed(() => (this.i18n.lang() === 'ar' ? 'nameAr' : 'nameEn'));

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<UserSummary | null>(null);
  protected readonly saving = signal(false);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly formError = signal('');
  protected readonly confirming = signal<UserSummary | null>(null);
  protected form: UserForm = this.blank();
  protected emailText = '';
  protected phoneText = '';
  protected roleCodes: string[] = [];
  protected allData = false;

  /** A user cannot be their own manager. */
  protected readonly managerOptions = computed(() => this.managers().filter((m) => m.id !== this.editing()?.id));

  ngOnInit(): void {
    this.reload();
    this.api.listRoles().subscribe({ next: (r) => this.roles.set(r), error: () => undefined });
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  page(e: PaginatorState): void {
    this.first.set(e.first ?? 0);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api.listUsers(this.search, this.status, this.first(), PAGE_SIZE).subscribe({
      next: (p) => {
        this.users.set(p.items);
        this.total.set(p.total);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.fail(e);
      },
    });
  }

  protected roleNames(u: UserSummary): string {
    const byCode = new Map(this.roles().map((r) => [r.code, this.i18n.lang() === 'ar' ? r.nameAr : r.nameEn]));
    return u.roles.map((c) => byCode.get(c) ?? c).join(', ') || '—';
  }

  protected scopeText(u: UserSummary): string {
    if (u.scopes.length === 0) return '—';
    return u.scopes.map((s) => (s.type === 'global' ? this.i18n.t('users.scopeAll') : this.i18n.t('scope.' + s.type))).join(', ');
  }

  openAdd(): void {
    this.prepare(null);
  }

  openEdit(u: UserSummary): void {
    this.prepare(u);
  }

  private prepare(u: UserSummary | null): void {
    this.editing.set(u);
    this.form = u
      ? { fullName: u.fullName, email: u.email, phone: u.phone, locale: u.locale, managerId: u.managerId }
      : this.blank();
    this.emailText = u?.email ?? '';
    this.phoneText = u?.phone ?? '';
    this.roleCodes = u ? [...u.roles] : [];
    this.allData = u?.scopes.some((s) => s.type === 'global') ?? false;
    this.errors.set({});
    this.formError.set('');
    this.formOpen.set(true);
    // the "reports to" list is loaded when the dialog first opens
    if (this.managers().length === 0) {
      this.api.listUsers('', true, 0, 200).subscribe({ next: (p) => this.managers.set(p.items), error: () => undefined });
    }
  }

  /** Once errors are showing, they follow what the user types, so a fixed field stops being red at once. */
  revalidate(): void {
    if (Object.keys(this.errors()).length === 0) return;
    this.errors.set(validateUser({ ...this.form, email: this.emailText.trim() || null, phone: this.phoneText.trim() || null }));
  }

  save(): void {
    this.form = { ...this.form, email: this.emailText.trim() || null, phone: this.phoneText.trim() || null };
    const errors = validateUser(this.form);
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) return;

    const edit = this.editing();
    this.saving.set(true);
    this.formError.set('');
    // keep scopes other than "global" (areas, territories) exactly as they are; this dialog only switches "all data"
    const keptScopes = (edit?.scopes ?? []).filter((s) => s.type !== 'global');
    const scopes: Scope[] = this.allData ? [GLOBAL] : keptScopes;

    if (!edit) {
      this.api.createUser(this.form, this.roleCodes, scopes).subscribe({
        next: (r) => {
          this.done(r.passwordLinkSent ? 'users.created' : 'users.createdNoLink');
        },
        error: (e) => this.saveFailed(e),
      });
      return;
    }
    // roles first: the server checks a new manager against the roles the user holds
    const steps: Observable<unknown>[] = [];
    if (!sameSet(edit.roles, this.roleCodes)) steps.push(this.api.setUserRoles(edit.id, this.roleCodes));
    steps.push(this.api.updateUser(edit.id, this.form));
    if (this.allData !== edit.scopes.some((s) => s.type === 'global')) steps.push(this.api.setUserScopes(edit.id, scopes));
    concat(...steps)
      .pipe(last())
      .subscribe({ next: () => this.done('users.saved'), error: (e) => this.saveFailed(e) });
  }

  private done(messageKey: string): void {
    this.saving.set(false);
    this.formOpen.set(false);
    this.notice.set({ severity: 'success', text: this.i18n.t(messageKey) });
    this.managers.set([]);
    this.load();
  }

  private saveFailed(e: unknown): void {
    this.saving.set(false);
    this.formError.set(serverMessage(e) ?? this.i18n.t(adminErrorKey(e)));
  }

  setActive(u: UserSummary, enabled: boolean): void {
    this.confirming.set(null);
    this.api.setUserActive(u.id, enabled).subscribe({
      next: () => {
        this.notice.set({ severity: 'success', text: this.i18n.t(enabled ? 'users.activated' : 'users.deactivated') });
        this.load();
      },
      error: (e) => this.fail(e),
    });
  }

  sendLink(u: UserSummary): void {
    this.api.sendPasswordLink(u.id).subscribe({
      next: () => this.notice.set({ severity: 'success', text: this.i18n.t('users.linkSent') }),
      error: (e) => this.fail(e),
    });
  }

  private fail(e: unknown): void {
    this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(adminErrorKey(e)) });
  }

  private blank(): UserForm {
    return { fullName: '', email: null, phone: null, locale: this.i18n.lang(), managerId: null };
  }

  protected readonly filterTarget = this;
  protected readonly savedFields: FilterField[] = [
    { key: 'search', label: 'common.search' },
    { key: 'status', label: 'users.status', text: (v: unknown) => this.statusOptions().find((o) => o.value === v)?.label },
  ];
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}
