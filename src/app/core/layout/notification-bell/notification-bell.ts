import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../../shared/icon/icon';
import { I18nService } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';
import { AppNotification, NotificationsApi } from '../../notifications/notifications.api';

const SHOWN = 6;

/** The top bar's bell: a dot while something is unread, and the latest notifications one click away. */
@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe, RouterLink, Icon, TPipe],
  host: { '(document:click)': 'onOutside($event)', '(keydown.escape)': 'open.set(false)' },
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.scss',
})
export class NotificationBell {
  protected readonly api = inject(NotificationsApi);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);
  protected readonly items = signal<AppNotification[] | null>(null);
  protected readonly failed = signal(false);

  protected toggle(): void {
    this.open.update((v) => !v);
    if (!this.open()) return;
    this.items.set(null);
    this.failed.set(false);
    this.api.list(false, SHOWN).subscribe({ next: (r) => this.items.set(r), error: () => this.failed.set(true) });
  }

  protected openItem(n: AppNotification): void {
    if (!n.readAt) this.api.markRead(n.id).subscribe({ error: () => undefined });
    this.open.set(false);
    void this.router.navigate(['/notifications']);
  }

  protected markAll(): void {
    this.api.markAllRead().subscribe({
      next: () => this.items.update((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) ?? null),
      error: () => undefined,
    });
  }

  protected onOutside(event: Event): void {
    // composedPath: the clicked element may already be gone from the page when this runs.
    if (!event.composedPath().includes(this.host.nativeElement)) this.open.set(false);
  }
}
