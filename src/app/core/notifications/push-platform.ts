import { Injectable } from '@angular/core';

/** The browser's own push features, behind one class so tests can replace them. */
@Injectable({ providedIn: 'root' })
export class PushPlatform {
  supported(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }
  permission(): NotificationPermission {
    return Notification.permission;
  }
  requestPermission(): Promise<NotificationPermission> {
    return Notification.requestPermission();
  }
  async current(): Promise<PushSubscription | null> {
    const registration = await navigator.serviceWorker.getRegistration();
    return (await registration?.pushManager.getSubscription()) ?? null;
  }
  async subscribe(publicKey: string): Promise<PushSubscription> {
    await navigator.serviceWorker.register(new URL('push-sw.js', document.baseURI));
    const registration = await navigator.serviceWorker.ready;
    return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(publicKey) });
  }
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
