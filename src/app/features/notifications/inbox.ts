import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { AppNotification, NotificationsApi } from '../../core/notifications/notifications.api';
import { PushCard } from './push-card';

const STEP = 20;

/** The signed-in user's own inbox, newest first. */
@Component({
  selector: 'app-inbox',
  imports: [DatePipe, Button, Message, PushCard, TPipe],
  templateUrl: './inbox.html',
  styles: `
    .bar { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-block-end: 0.75rem; }
    .end { margin-inline-start: auto; }
    .list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.5rem; }
    .item { display: flex; gap: 1rem; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 12px; background: var(--p-content-background, #fff); }
    .item.unread { border-inline-start: 4px solid var(--p-primary-color); }
    .text { display: flex; flex-direction: column; gap: 0.2rem; min-inline-size: 0; }
  `,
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

  private load(): void {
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
