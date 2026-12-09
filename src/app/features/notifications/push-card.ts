import { Component, OnInit, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { TPipe } from '../../core/i18n/t.pipe';
import { WebPush } from '../../core/notifications/web-push.service';

/** Turns browser notifications on or off, above the inbox (dashboard and pharmacy web). */
@Component({
  selector: 'app-push-card',
  imports: [Button, Message, TPipe],
  templateUrl: './push-card.html',
  styles: `
    .card { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; margin-block-end: 0.75rem; border: 1px solid var(--p-content-border-color, #ddd); border-radius: 12px; background: var(--p-content-background, #fff); }
    .card div { display: flex; flex-direction: column; gap: 0.2rem; }
  `,
})
export class PushCard implements OnInit {
  protected readonly push = inject(WebPush);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    void this.run(() => this.push.refresh());
  }

  enable(): Promise<void> {
    return this.run(() => this.push.enable());
  }

  disable(): Promise<void> {
    return this.run(() => this.push.disable());
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.failed.set(false);
    try {
      await action();
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
