import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { I18nService } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { AppNotification, NotificationsApi } from '../notifications/notifications.api';

const SHOWN = 6;

/** The top bar's bell: a dot while something is unread, and the latest notifications one click away. */
@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe, RouterLink, Icon, TPipe],
  host: { '(document:click)': 'onOutside($event)', '(keydown.escape)': 'open.set(false)' },
  template: `
    <button type="button" class="iconbtn" [attr.aria-label]="('menu.notifications' | t) + (api.unread() ? ' (' + api.unread() + ')' : '')" [attr.aria-expanded]="open()" aria-haspopup="true" (click)="toggle()" data-testid="bell">
      <app-icon name="bell" />
      @if (api.unread() > 0) { <i class="dot" data-testid="bell-dot"></i> }
    </button>
    @if (open()) {
      <div class="panel" data-testid="bell-panel">
        <div class="head">
          <b>{{ 'menu.notifications' | t }}</b>
          @if (api.unread() > 0) { <button type="button" class="link" (click)="markAll()" data-testid="bell-read-all">{{ 'bell.readAll' | t }}</button> }
        </div>
        @if (failed()) { <p>{{ 'bell.failed' | t }}</p> }
        @else if (items() === null) { <p>{{ 'search.searching' | t }}</p> }
        @else if (!items()!.length) { <p data-testid="bell-empty">{{ 'bell.empty' | t }}</p> }
        @for (n of items() ?? []; track n.id) {
          <button type="button" class="item" [class.unread]="!n.readAt" (click)="openItem(n)" data-testid="bell-item">
            <b>{{ i18n.lang() === 'ar' ? n.titleAr : n.titleEn }}</b>
            <span>{{ i18n.lang() === 'ar' ? n.bodyAr : n.bodyEn }}</span>
            <time>{{ n.createdAt | date: 'short' }}</time>
          </button>
        }
        <a routerLink="/notifications" (click)="open.set(false)" data-testid="bell-all">{{ 'bell.seeAll' | t }}</a>
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; }
    .iconbtn { position: relative; display: grid; place-items: center; inline-size: 38px; block-size: 38px; border: 1px solid var(--line); border-radius: 9px; background: var(--surf); color: var(--ink7); cursor: pointer; }
    .dot { position: absolute; inset-block-start: 7px; inset-inline-end: 8px; inline-size: 9px; block-size: 9px; border: 2px solid var(--surf); border-radius: 50%; background: #e11d48; }
    .panel { position: absolute; z-index: 40; inset-block-start: calc(100% + 6px); inset-inline-end: 0; inline-size: min(22rem, 90vw); max-block-size: 70vh; overflow-y: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--surf); box-shadow: 0 16px 32px -12px rgb(15 23 42 / 0.3); }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.7rem 0.85rem; border-block-end: 1px solid var(--line); }
    .link { border: 0; background: none; color: var(--p6); font-size: 0.8rem; cursor: pointer; }
    .item { display: flex; flex-direction: column; gap: 0.15rem; inline-size: 100%; padding: 0.6rem 0.85rem; text-align: start; border: 0; border-block-end: 1px solid var(--line2); background: none; color: var(--ink); font-size: 0.87rem; cursor: pointer; }
    .item b { font-weight: 500; }
    .item span { color: var(--ink6); font-size: 0.82rem; }
    .item time { color: var(--ink6); font-size: 0.74rem; }
    .item.unread { background: var(--p0); }
    .item.unread b { font-weight: 600; }
    p { margin: 0; padding: 0.85rem; font-size: 0.85rem; color: var(--ink6); }
    a { display: block; padding: 0.65rem; text-align: center; color: var(--p6); font-size: 0.85rem; font-weight: 500; text-decoration: none; }
  `,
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
