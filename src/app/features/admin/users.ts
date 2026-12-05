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
import { AdminApi, RoleInfo, Scope, UserForm, UserSummary } from '../../core/admin/admin.api';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage, validateUser } from './user-form';

const PAGE_SIZE = 20;
const GLOBAL: Scope = { type: 'global', ref: null };

/** W-31: users and roles. Table, add/edit dialog, activate/deactivate, send password link. */
@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, Button, Checkbox, Dialog, InputText, Message, MultiSelect, Paginator, Select, Tag, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'users.title' | t }}</h1>
        <p class="muted">{{ 'users.subtitle' | t }}</p>
      </div>
      <p-button icon="pi pi-plus" [label]="'users.add' | t" (onClick)="openAdd()" data-testid="add-user" />
    </header>

    @if (notice(); as n) {
      <p-message [severity]="n.severity" [closable]="true" (onClose)="notice.set(null)" data-testid="notice">{{ n.text }}</p-message>
    }

    <div class="filters">
      <input pInputText type="search" [(ngModel)]="search" (keyup.enter)="reload()" [placeholder]="'users.search' | t" data-testid="search" />
      <p-select
        [options]="statusOptions()"
        optionLabel="label"
        optionValue="value"
        [(ngModel)]="status"
        (onChange)="reload()"
        [ariaLabel]="'users.status' | t"
      />
      <p-button severity="secondary" [label]="'common.search' | t" (onClick)="reload()" />
    </div>

    <table class="grid" data-testid="users-table">
      <thead>
        <tr>
          <th>{{ 'users.name' | t }}</th>
          <th>{{ 'users.contact' | t }}</th>
          <th>{{ 'users.role' | t }}</th>
          <th>{{ 'users.scope' | t }}</th>
          <th>{{ 'users.status' | t }}</th>
          <th>{{ 'users.lastLogin' | t }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (u of users(); track u.id) {
          <tr [class.inactive]="!u.isActive">
            <td>
              <b>{{ u.fullName }}</b>
            </td>
            <td class="ltr">{{ u.email }}<br />{{ u.phone }}</td>
            <td>{{ roleNames(u) }}</td>
            <td>{{ scopeText(u) }}</td>
            <td>
              @if (!u.isActive) {
                <p-tag severity="secondary" [value]="'users.inactive' | t" />
              } @else if (u.mustSetPassword) {
                <p-tag severity="warn" [value]="'users.pending' | t" />
              } @else {
                <p-tag severity="success" [value]="'users.active' | t" />
              }
            </td>
            <td class="ltr">{{ u.lastLoginAt ? (u.lastLoginAt | date: 'yyyy-MM-dd HH:mm') : '—' }}</td>
            <td class="row-actions">
              <p-button size="small" severity="secondary" variant="text" [label]="'common.edit' | t" (onClick)="openEdit(u)" data-testid="edit-user" />
              @if (u.isActive && u.mustSetPassword && u.phone) {
                <p-button size="small" severity="secondary" variant="text" [label]="'users.sendLink' | t" (onClick)="sendLink(u)" />
              }
              @if (u.id !== auth.session()?.userId) {
                <p-button
                  size="small"
                  [severity]="u.isActive ? 'danger' : 'secondary'"
                  variant="text"
                  [label]="(u.isActive ? 'users.deactivate' : 'users.activate') | t"
                  (onClick)="u.isActive ? (confirming.set(u)) : setActive(u, true)"
                  data-testid="toggle-active"
                />
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="7" class="muted">{{ (loading() ? 'common.loading' : 'users.empty') | t }}</td>
          </tr>
        }
      </tbody>
    </table>
    <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="page($event)" />

    <p-dialog
      [visible]="formOpen()"
      (visibleChange)="formOpen.set($event)"
      [modal]="true"
      [style]="{ width: '34rem', maxWidth: '95vw' }"
      [header]="(editing() ? 'users.edit' : 'users.add') | t"
    >
      <form class="form" (ngSubmit)="save()" (input)="revalidate()" novalidate data-testid="user-form">
        <label for="fullName">{{ 'users.fullName' | t }}</label>
        <input pInputText id="fullName" name="fullName" [(ngModel)]="form.fullName" [fluid]="true" />
        @if (errors()['fullName']; as e) {
          <small class="err" data-testid="err-fullName">{{ e | t }}</small>
        }

        <div class="two">
          <div>
            <label for="email">{{ 'users.email' | t }}</label>
            <input pInputText id="email" name="email" type="email" class="ltr" [(ngModel)]="emailText" [fluid]="true" />
            @if (errors()['email']; as e) {
              <small class="err" data-testid="err-email">{{ e | t }}</small>
            }
          </div>
          <div>
            <label for="phone">{{ 'users.phone' | t }}</label>
            <input pInputText id="phone" name="phone" type="tel" class="ltr" [(ngModel)]="phoneText" [fluid]="true" />
            @if (errors()['phone']; as e) {
              <small class="err" data-testid="err-phone">{{ e | t }}</small>
            }
          </div>
        </div>
        @if (errors()['contact']; as e) {
          <small class="err" data-testid="err-contact">{{ e | t }}</small>
        }
        <small class="muted">{{ 'users.linkHint' | t }}</small>

        <label for="roles">{{ 'users.role' | t }}</label>
        <p-multiselect
          inputId="roles"
          name="roles"
          [options]="roles()"
          [optionLabel]="roleLabelField()"
          optionValue="code"
          [(ngModel)]="roleCodes"
          [filter]="false"
          [showToggleAll]="false"
          [fluid]="true"
          appendTo="body"
          [placeholder]="'users.rolePlaceholder' | t"
        />

        <div class="two">
          <div>
            <label for="manager">{{ 'users.reportsTo' | t }}</label>
            <p-select
              inputId="manager"
              name="manager"
              [options]="managerOptions()"
              optionLabel="fullName"
              optionValue="id"
              [(ngModel)]="form.managerId"
              [showClear]="true"
              [filter]="true"
              [fluid]="true"
              appendTo="body"
              [placeholder]="'users.none' | t"
            />
          </div>
          <div>
            <label for="locale">{{ 'users.language' | t }}</label>
            <p-select
              inputId="locale"
              name="locale"
              [options]="localeOptions"
              optionLabel="label"
              optionValue="value"
              [(ngModel)]="form.locale"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="check">
          <p-checkbox inputId="global" name="global" [binary]="true" [(ngModel)]="allData" />
          <label for="global">{{ 'users.allData' | t }}</label>
        </div>
        <small class="muted">{{ 'users.scopeHint' | t }}</small>

        @if (formError()) {
          <p-message severity="error" data-testid="form-error">{{ formError() }}</p-message>
        }
        <div class="dialog-actions">
          <p-button type="button" severity="secondary" [label]="'common.cancel' | t" (onClick)="formOpen.set(false)" />
          <p-button type="submit" [label]="(editing() ? 'common.save' : 'users.create') | t" [loading]="saving()" data-testid="save-user" />
        </div>
      </form>
    </p-dialog>

    <p-dialog
      [visible]="confirming() !== null"
      (visibleChange)="!$event && confirming.set(null)"
      [modal]="true"
      [style]="{ width: '26rem', maxWidth: '95vw' }"
      [header]="'users.deactivate' | t"
    >
      <p>{{ 'users.deactivateText' | t }} <b>{{ confirming()?.fullName }}</b></p>
      <div class="dialog-actions">
        <p-button severity="secondary" [label]="'common.cancel' | t" (onClick)="confirming.set(null)" />
        <p-button severity="danger" [label]="'users.deactivate' | t" (onClick)="setActive(confirming()!, false)" data-testid="confirm-deactivate" />
      </div>
    </p-dialog>
  `,
  styleUrl: './admin.scss',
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
    const steps: Observable<unknown>[] = [this.api.updateUser(edit.id, this.form)];
    if (!sameSet(edit.roles, this.roleCodes)) steps.push(this.api.setUserRoles(edit.id, this.roleCodes));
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
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}
