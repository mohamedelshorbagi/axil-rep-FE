import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { AdminApi, AuditEntry } from '../../../core/admin/admin.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { adminErrorKey } from '../user-form';

const PAGE_SIZE = 20;

/** Who did what and when. Read-only; newest first. */
@Component({
  selector: 'app-admin-audit',
  imports: [DatePipe, FormsModule, Button, InputText, Message, Paginator, Select, TPipe],
  templateUrl: './audit.html',
  styleUrl: '../admin.scss',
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
