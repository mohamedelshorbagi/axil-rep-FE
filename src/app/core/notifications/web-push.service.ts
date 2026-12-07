import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { PushPlatform } from './push-platform';

/** hidden: the browser cannot, or the company has not switched web push on. */
export type PushState = 'hidden' | 'blocked' | 'off' | 'on';

/**
 * Browser push for the signed-in user (backend /devices). The company's public key comes from the server.
 * Permission is asked only when the user presses the button.
 */
@Injectable({ providedIn: 'root' })
export class WebPush {
  private readonly http = inject(HttpClient);
  private readonly platform = inject(PushPlatform);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/devices`;
  readonly state = signal<PushState>('hidden');

  get supported(): boolean {
    return this.platform.supported();
  }

  async refresh(): Promise<void> {
    if (!this.supported || (await this.publicKey()) === null) {
      this.state.set('hidden');
      return;
    }
    if (this.platform.permission() === 'denied') {
      this.state.set('blocked');
      return;
    }
    const subscription = await this.platform.current();
    // registering again moves this browser to whoever is signed in now, so an earlier user's messages stop here
    if (subscription) await this.register(subscription);
    this.state.set(subscription ? 'on' : 'off');
  }

  async enable(): Promise<void> {
    const key = await this.publicKey();
    if (key === null) {
      this.state.set('hidden');
      return;
    }
    const permission = await this.platform.requestPermission();
    if (permission !== 'granted') {
      this.state.set(permission === 'denied' ? 'blocked' : 'off');
      return;
    }
    const subscription = await this.platform.subscribe(key);
    try {
      await this.register(subscription);
    } catch (error) {
      await subscription.unsubscribe();
      throw error;
    }
    this.state.set('on');
  }

  /** Stops push in this browser. The browser is unsubscribed even when the server cannot be reached. */
  async disable(): Promise<void> {
    if (!this.supported) return;
    const subscription = await this.platform.current();
    if (subscription) {
      try {
        await firstValueFrom(this.http.delete(this.root, { params: new HttpParams().set('token', token(subscription)) }));
      } catch (error) {
        // 404 only means the server no longer knew this browser
        if (!(error instanceof HttpErrorResponse && error.status === 404)) console.warn('Could not remove the push subscription on the server');
      }
      await subscription.unsubscribe();
    }
    if (this.state() === 'on') this.state.set('off');
  }

  private async register(subscription: PushSubscription): Promise<void> {
    await firstValueFrom(this.http.put(this.root, { platform: 'web', token: token(subscription) }));
  }

  /** null when the company has not switched web push on (404). */
  private async publicKey(): Promise<string | null> {
    try {
      return (await firstValueFrom(this.http.get<{ publicKey: string }>(`${this.root}/web-push/public-key`))).publicKey || null;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) return null;
      throw error;
    }
  }
}

const token = (subscription: PushSubscription): string => JSON.stringify(subscription.toJSON());
