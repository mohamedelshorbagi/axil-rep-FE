import { Icon } from '../../../shared/icon/icon';
import { Columns } from '../../../shared/columns/columns';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Tab, TabList, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { AdminApi, MasterInput, MasterItem, MasterList } from '../../../core/admin/admin.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from '../user-form';

export const MASTER_LISTS: readonly MasterList[] = ['areas', 'specialties', 'classes', 'expense-types', 'product-lines'];

/** Translation keys of the errors in a master-data form; an empty object means it can be sent. */
export function validateMaster(list: MasterList, f: MasterInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!f.code.trim()) errors['code'] = 'master.err.codeRequired';
  else if (f.code.trim().length > 40) errors['code'] = 'master.err.codeLong';
  if (!f.nameEn.trim()) errors['nameEn'] = 'master.err.nameRequired';
  if (!f.nameAr.trim()) errors['nameAr'] = 'master.err.nameRequired';
  if (list === 'classes' && !f.kind) errors['kind'] = 'master.err.kindRequired';
  if (list === 'product-lines' && f.sortOrder != null && (f.sortOrder < 0 || f.sortOrder > 10_000 || !Number.isInteger(f.sortOrder))) {
    errors['sortOrder'] = 'master.err.sortOrder';
  }
  return errors;
}

/** W-33: the lookup lists (areas, specialties, classes, expense types, product lines), one tab each. */
@Component({
  selector: 'app-admin-master-data',
  imports: [FormsModule, Button, Checkbox, Dialog, InputNumber, InputText, Message, Select, Tab, TabList, Tabs, Tag, TPipe, Columns, Icon],
  templateUrl: './master-data.html',
  styleUrl: '../admin.scss',
})
export class AdminMasterData implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18nService);

  protected readonly lists = MASTER_LISTS;
  protected readonly list = signal<MasterList>('areas');
  protected readonly items = signal<MasterItem[]>([]);
  protected readonly areas = signal<MasterItem[]>([]);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<MasterItem | null>(null);
  protected readonly deleting = signal<MasterItem | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  protected form = this.blank();

  protected readonly kindOptions = computed(() => [
    { label: this.i18n.t('master.kind.doctor'), value: 'doctor' },
    { label: this.i18n.t('master.kind.pharmacy'), value: 'pharmacy' },
  ]);
  /** An area cannot be its own parent. */
  protected readonly parentOptions = computed(() => this.areas().filter((a) => a.id !== this.editing()?.id));

  ngOnInit(): void {
    this.reload();
  }

  protected select(l: MasterList): void {
    if (l === this.list()) return;
    this.list.set(l);
    this.notice.set(null);
    this.reload();
  }

  protected parentName(i: MasterItem): string {
    return this.areas().find((a) => a.id === i.parentId)?.nameEn ?? '—';
  }

  protected openForm(item: MasterItem | null): void {
    this.editing.set(item);
    this.formError.set(null);
    this.errors.set({});
    this.form = item
      ? { code: item.code, nameEn: item.nameEn, nameAr: item.nameAr, active: item.active, parentId: item.parentId, kind: item.kind, sortOrder: item.sortOrder }
      : this.blank();
    this.formOpen.set(true);
  }

  protected revalidate(): void {
    if (Object.keys(this.errors()).length) this.errors.set(validateMaster(this.list(), this.form));
  }

  protected saveForm(): void {
    const errs = validateMaster(this.list(), this.form);
    this.errors.set(errs);
    if (Object.keys(errs).length) return;
    const input: MasterInput = { ...this.form, code: this.form.code.trim(), nameEn: this.form.nameEn.trim(), nameAr: this.form.nameAr.trim() };
    const edit = this.editing();
    this.saving.set(true);
    const call = edit ? this.api.updateMaster(this.list(), edit.id, input) : this.api.createMaster(this.list(), input);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notice.set({ severity: 'success', text: this.i18n.t('master.saved') });
        this.reload();
      },
      error: (e) => {
        this.saving.set(false);
        this.formError.set(this.errorText(e));
      },
    });
  }

  protected remove(item: MasterItem): void {
    this.api.deleteMaster(this.list(), item.id).subscribe({
      next: () => {
        this.deleting.set(null);
        this.notice.set({ severity: 'success', text: this.i18n.t('master.deleted') });
        this.reload();
      },
      error: (e) => {
        this.deleting.set(null);
        this.notice.set({ severity: 'error', text: this.errorText(e) });
      },
    });
  }

  private reload(): void {
    this.api.listMaster(this.list()).subscribe({
      next: (r) => {
        this.items.set(r);
        if (this.list() === 'areas') this.areas.set(r);
      },
      error: (e) => this.notice.set({ severity: 'error', text: this.errorText(e) }),
    });
    // area names are needed for the parent column and the parent picker
    if (this.list() !== 'areas') this.api.listMaster('areas').subscribe({ next: (r) => this.areas.set(r) });
  }

  private errorText(e: unknown): string {
    if (e instanceof HttpErrorResponse && e.status === 409) {
      const server = (e.error as { error?: unknown } | null)?.error;
      return typeof server === 'string' ? server : this.i18n.t('master.err.conflict');
    }
    return serverMessage(e) ?? this.i18n.t(adminErrorKey(e));
  }

  private blank(): MasterInput {
    return { code: '', nameEn: '', nameAr: '', active: true, parentId: null, kind: null, sortOrder: null };
  }
}
