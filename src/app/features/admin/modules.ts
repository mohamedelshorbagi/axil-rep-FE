import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Message } from 'primeng/message';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AdminApi } from '../../core/admin/admin.api';
import { AppConfigService, ModuleInfo } from '../../core/config/app-config.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { adminErrorKey, serverMessage } from './user-form';

/** W-32: a switch per product module. An off module is hidden everywhere and keeps its data. */
@Component({
  selector: 'app-admin-modules',
  imports: [FormsModule, Message, ToggleSwitch, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'modules.title' | t }}</h1>
        <p class="muted">{{ 'modules.subtitle' | t }}</p>
      </div>
    </header>

    @if (notice(); as n) {
      <p-message [severity]="n.severity" [closable]="true" (onClose)="notice.set(null)" data-testid="notice">{{ n.text }}</p-message>
    }

    <div class="cards">
      @for (m of modules(); track m.code) {
        <div class="card" data-testid="module-card">
          <div class="top">
            <b>{{ name(m) }}</b>
            <p-toggleswitch
              [ngModel]="m.enabled"
              (ngModelChange)="toggle(m, $event)"
              [disabled]="busy() === m.code"
              [ariaLabel]="name(m)"
            />
          </div>
          <span class="muted">{{ (m.enabled ? 'modules.on' : 'modules.off') | t }}</span>
        </div>
      }
    </div>
  `,
  styleUrl: './admin.scss',
  styles: `
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 0.75rem; }
    .card { background: var(--p-content-background, #fff); border: 1px solid var(--p-content-border-color, #e5e7eb); border-radius: 0.5rem; padding: 0.9rem 1rem; display: flex; flex-direction: column; gap: 0.35rem; }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  `,
})
export class AdminModules implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18nService);
  private readonly appConfig = inject(AppConfigService);

  protected readonly modules = signal<ModuleInfo[]>([]);
  protected readonly busy = signal<string | null>(null);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  ngOnInit(): void {
    this.api.listModules().subscribe({ next: (m) => this.modules.set(m), error: (e) => this.fail(e) });
  }

  protected name(m: ModuleInfo): string {
    return this.i18n.lang() === 'ar' ? m.nameAr : m.nameEn;
  }

  /** Optimistic: the switch moves at once and goes back if the server refuses. */
  toggle(m: ModuleInfo, enabled: boolean): void {
    this.setLocal(m.code, enabled);
    this.busy.set(m.code);
    this.api.setModuleEnabled(m.code, enabled).subscribe({
      next: () => {
        this.busy.set(null);
        // keep the menu in step without waiting for a reload
        this.appConfig.value.modules = this.appConfig.value.modules.map((x) => (x.code === m.code ? { ...x, enabled } : x));
        this.notice.set({ severity: 'success', text: this.i18n.t('modules.saved') });
      },
      error: (e) => {
        this.busy.set(null);
        this.setLocal(m.code, !enabled);
        this.fail(e);
      },
    });
  }

  private setLocal(code: string, enabled: boolean): void {
    this.modules.update((list) => list.map((x) => (x.code === code ? { ...x, enabled } : x)));
  }

  private fail(e: unknown): void {
    this.notice.set({ severity: 'error', text: serverMessage(e) ?? this.i18n.t(adminErrorKey(e)) });
  }
}
