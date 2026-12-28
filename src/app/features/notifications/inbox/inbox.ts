import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AppNotification, NotificationsApi } from '../../../core/notifications/notifications.api';
import { PushCard } from '../push-card/push-card';

const STEP = 20;

/** The signed-in user's own inbox, newest first. */
@Component({
  selector: 'app-inbox',
  imports: [DatePipe, Button, PushCard, TPipe, EmptyState, ErrorState, Skeleton],
  templateUrl: './inbox.html',
  styleUrl: './inbox.scss',
})
export class Inbox implements OnInit {
  protected readonly api = inject(NotificationsApi);
  private readonly i18n = inject(I18nService);
  protected readonly items = signal<AppNotification[]>([]);
  protected readonly unreadOnly = signal(false);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  /** True while the server returned as many as were asked for, so there may be more. */
  protected readonly more = signal(false);
  private take = STEP;
  private request = 0;

  protected ar(): boolean {
    return this.i18n.lang() === 'ar';
  }

  ngOnInit(): void {
    this.api.refreshUnread();
    this.load();
  }

  setUnreadOnly(v: boolean): void {
    this.unreadOnly.set(v);
    this.take = STEP;
    this.load();
  }

  showMore(): void {
    this.take += STEP;
    this.load();
  }

  read(n: AppNotification): void {
    this.api.markRead(n.id).subscribe({
      next: () => this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x))),
      error: () => this.failed.set(true),
    });
  }

  readAll(): void {
    this.busy.set(true);
    this.api.markAllRead().subscribe({
      next: () => { this.busy.set(false); this.load(); },
      error: () => { this.busy.set(false); this.failed.set(true); },
    });
  }

  protected load(): void {
    const mine = ++this.request;
    this.api.list(this.unreadOnly(), this.take).subscribe({
      next: (r) => {
        if (mine !== this.request) return;
        this.items.set(r);
        this.more.set(r.length >= this.take);
        this.loaded.set(true);
        this.failed.set(false);
      },
      error: () => { if (mine === this.request) this.failed.set(true); },
    });
  }
}
