import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { AdminApi, AuditEntry } from '../../core/admin/admin.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { adminErrorKey } from './user-form';

const PAGE_SIZE = 20;

/** Who did what and when. Read-only; newest first. */
@Component({
  selector: 'app-admin-audit',
  imports: [DatePipe, FormsModule, Button, InputText, Message, Paginator, Select, TPipe],
  template: `
    <header class="page-head">
      <div>
        <h1>{{ 'audit.title' | t }}</h1>
        <p class="muted">{{ 'audit.subtitle' | t }}</p>
      </div>
    </header>

    @if (error()) {
      <p-message severity="error" data-testid="notice">{{ error() }}</p-message>
    }

    <div class="filters">
      <p-select
        [options]="typeOptions"
        optionLabel="label"
        optionValue="value"
        [(ngModel)]="entityType"
        [placeholder]="'audit.allTypes' | t"
        [showClear]="true"
        [ariaLabel]="'audit.entity' | t"
      />
      <input pInputText [(ngModel)]="action" [placeholder]="'audit.actionPlaceholder' | t" [attr.aria-label]="'audit.action' | t" />
      <label>{{ 'audit.from' | t }} <input pInputText type="date" [(ngModel)]="from" /></label>
      <label>{{ 'audit.to' | t }} <input pInputText type="date" [(ngModel)]="to" /></label>
      <p-button severity="secondary" [label]="'common.search' | t" (onClick)="reload()" data-testid="apply" />
    </div>

    <table class="grid" data-testid="audit-table">
      <thead>
        <tr>
          <th>{{ 'audit.when' | t }}</th>
          <th>{{ 'audit.who' | t }}</th>
          <th>{{ 'audit.action' | t }}</th>
          <th>{{ 'audit.entity' | t }}</th>
          <th>{{ 'audit.details' | t }}</th>
        </tr>
      </thead>
      <tbody>
        @for (a of entries(); track a.id) {
          <tr>
            <td class="ltr">{{ a.occurredAt | date: 'yyyy-MM-dd HH:mm:ss' }}</td>
            <td>{{ a.actorName ?? '—' }}</td>
            <td><code>{{ a.action }}</code></td>
            <td>{{ a.entityType }}<br /><small class="muted ltr">{{ a.entityId }}</small></td>
            <td>
              @if (a.beforeJson || a.afterJson) {
                <details>
                  <summary>{{ 'audit.show' | t }}</summary>
                  @if (a.beforeJson) {
                    <div class="ltr"><b>{{ 'audit.before' | t }}</b> <code>{{ a.beforeJson }}</code></div>
                  }
                  @if (a.afterJson) {
                    <div class="ltr"><b>{{ 'audit.after' | t }}</b> <code>{{ a.afterJson }}</code></div>
                  }
                </details>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="5" class="muted">{{ 'audit.empty' | t }}</td>
          </tr>
        }
      </tbody>
    </table>
    <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="page($event)" />
  `,
  styleUrl: './admin.scss',
})
export class AdminAudit implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18nService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly entries = signal<AuditEntry[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);
  protected readonly error = signal('');

  protected entityType: string | null = null;
  protected action = '';
  protected from = '';
  protected to = '';
  protected readonly typeOptions = ['user', 'role', 'module', 'setting', 'pricing_rule', 'area', 'specialty', 'customer_class', 'expense_type', 'product_line'].map((v) => ({ label: v, value: v }));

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

  private load(): void {
    this.error.set('');
    this.api
      .audit({
        entityType: this.entityType ?? undefined,
        action: this.action,
        from: this.from || undefined,
        to: this.to || undefined,
        skip: this.first(),
        take: PAGE_SIZE,
      })
      .subscribe({
        next: (p) => {
          this.entries.set(p.items);
          this.total.set(p.total);
        },
        error: (e) => this.error.set(this.i18n.t(adminErrorKey(e))),
      });
  }
}
