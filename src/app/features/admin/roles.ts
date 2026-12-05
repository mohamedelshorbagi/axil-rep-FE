import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { AdminApi, PermissionInfo, RoleInfo } from '../../core/admin/admin.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from './user-form';

/** Roles and what each may do. The admin role always holds every permission and is shown read-only. */
@Component({
  selector: 'app-admin-roles',
  imports: [FormsModule, Button, Checkbox, Message, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'roles.title' | t }}</h1>
        <p class="muted">{{ 'roles.subtitle' | t }}</p>
      </div>
    </header>

    @if (notice(); as n) {
      <p-message [severity]="n.severity" [closable]="true" (onClose)="notice.set(null)" data-testid="notice">{{ n.text }}</p-message>
    }

    <div class="roles">
      <nav class="role-list" [attr.aria-label]="'roles.title' | t">
        @for (r of roles(); track r.id) {
          <button type="button" class="role" [class.on]="r.id === selectedId()" (click)="select(r)" data-testid="role-item">
            <b>{{ label(r) }}</b>
            <span class="muted">{{ 'hierarchy.' + r.hierarchy | t }} · {{ r.permissions.length }}</span>
          </button>
        }
      </nav>

      @if (selected(); as r) {
        <section class="perms">
          <h2>{{ label(r) }}</h2>
          @if (locked()) {
            <p class="muted" data-testid="locked">{{ 'roles.adminLocked' | t }}</p>
          }
          @for (p of permissions(); track p.code) {
            <div class="check">
              <p-checkbox
                [inputId]="'p-' + p.code"
                [binary]="true"
                [disabled]="locked()"
                [ngModel]="draft().has(p.code)"
                (ngModelChange)="toggle(p.code, $event)"
              />
              <label [for]="'p-' + p.code"><code>{{ p.code }}</code> <span class="muted">{{ p.description }}</span></label>
            </div>
          }
          <div class="dialog-actions">
            <p-button [label]="'common.save' | t" [disabled]="locked() || !dirty()" [loading]="saving()" (onClick)="save()" data-testid="save-role" />
          </div>
        </section>
      }
    </div>
  `,
  styleUrl: './admin.scss',
  styles: `
    .roles { display: grid; grid-template-columns: 16rem 1fr; gap: 1.5rem; align-items: start; }
    .role-list { display: flex; flex-direction: column; gap: 0.35rem; }
    .role { text-align: start; padding: 0.6rem 0.75rem; border: 1px solid var(--p-content-border-color, #e5e7eb); border-radius: 0.5rem; background: var(--p-content-background, #fff); cursor: pointer; display: flex; flex-direction: column; }
    .role.on { border-color: var(--p-primary-color, #10b981); box-shadow: 0 0 0 1px var(--p-primary-color, #10b981); }
    .perms { background: var(--p-content-background, #fff); padding: 1rem; border-radius: 0.5rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .perms h2 { margin: 0; font-size: 1.15rem; }
    @media (max-width: 48rem) { .roles { grid-template-columns: 1fr; } }
  `,
})
export class AdminRoles implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18nService);

  protected readonly roles = signal<RoleInfo[]>([]);
  protected readonly permissions = signal<PermissionInfo[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly draft = signal<Set<string>>(new Set());
  protected readonly saving = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  protected readonly selected = computed(() => this.roles().find((r) => r.id === this.selectedId()) ?? null);
  protected readonly locked = computed(() => this.selected()?.code === 'admin');
  protected readonly dirty = computed(() => {
    const r = this.selected();
    if (!r) return false;
    const d = this.draft();
    return d.size !== r.permissions.length || r.permissions.some((p) => !d.has(p));
  });

  ngOnInit(): void {
    this.api.listPermissions().subscribe({ next: (p) => this.permissions.set(p), error: (e) => this.fail(e) });
    this.api.listRoles().subscribe({
      next: (r) => {
        this.roles.set(r);
        if (r.length > 0) this.select(r[0]);
      },
      error: (e) => this.fail(e),
    });
  }

  protected label(r: RoleInfo): string {
    return this.i18n.lang() === 'ar' ? r.nameAr : r.nameEn;
  }

  select(r: RoleInfo): void {
    this.selectedId.set(r.id);
    this.draft.set(new Set(r.permissions));
  }

  toggle(code: string, on: boolean): void {
    const next = new Set(this.draft());
    if (on) next.add(code);
    else next.delete(code);
    this.draft.set(next);
  }

  save(): void {
    const r = this.selected();
    if (!r) return;
    this.saving.set(true);
    this.api.setRolePermissions(r.id, [...this.draft()]).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.roles.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        this.select(updated);
        this.notice.set({ severity: 'success', text: this.i18n.t('roles.saved') });
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      },
    });
  }

  private fail(e: unknown): void {
    this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(adminErrorKey(e)) });
  }
}
