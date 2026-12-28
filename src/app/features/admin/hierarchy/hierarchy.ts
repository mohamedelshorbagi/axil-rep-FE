import { EmptyState, Skeleton } from '../../../shared/state/state';
import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { AdminApi, HierarchyMember } from '../../../core/admin/admin.api';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from '../user-form';
import { PARENT_ROLE, TreeKind, buildTree, eligibleManagers } from './hierarchy-tree';

/** Employee hierarchy: the medical and sales reporting trees, and who each person reports to. */
@Component({
  selector: 'app-admin-hierarchy',
  imports: [NgTemplateOutlet, FormsModule, Button, Dialog, Message, Select, Tag, TPipe, EmptyState, Skeleton],
  templateUrl: './hierarchy.html',
  styleUrls: ['../admin.scss', './hierarchy.scss'],
})
export class AdminHierarchy implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  protected readonly members = signal<HierarchyMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly canManage = computed(() => this.auth.hasPermission('hierarchy.manage'));
  protected readonly trees = computed(() =>
    (['medical', 'sales'] as TreeKind[]).map((kind) => ({ kind, ...buildTree(kind, this.members()) })),
  );

  protected readonly editing = signal<HierarchyMember | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected managerId: string | null = null;
  protected readonly managerOptions = computed(() => {
    const member = this.editing();
    return member ? eligibleManagers(member, this.members()) : [];
  });

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.api.listHierarchy().subscribe({
      next: (m) => {
        this.members.set(m);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(adminErrorKey(e)) });
      },
    });
  }

  protected roleNames(m: HierarchyMember): string {
    return m.roles.map((r) => this.i18n.t('role.' + r)).join(', ');
  }

  protected canChange(m: HierarchyMember): boolean {
    return this.canManage() && m.roles.some((r) => r in PARENT_ROLE);
  }

  protected parentRoleNames(m: HierarchyMember): string {
    const parents = new Set(m.roles.filter((r) => r in PARENT_ROLE).map((r) => PARENT_ROLE[r]));
    return [...parents].map((r) => this.i18n.t('role.' + r)).join(' / ');
  }

  openChange(m: HierarchyMember): void {
    this.editing.set(m);
    // a current manager at the wrong level is not offered again, so the box starts empty
    this.managerId = this.managerOptions().some((o) => o.id === m.managerId) ? m.managerId : null;
    this.formError.set('');
  }

  save(): void {
    const member = this.editing();
    if (!member) return;
    this.saving.set(true);
    this.formError.set('');
    this.api.setManager(member.id, this.managerId ?? null).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.notice.set({ severity: 'success', text: this.i18n.t('emp.saved') });
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.formError.set(serverMessage(e) ?? this.i18n.t(adminErrorKey(e)));
      },
    });
  }
}
