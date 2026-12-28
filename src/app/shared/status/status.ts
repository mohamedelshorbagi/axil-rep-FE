import { Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../icon/icon';

export type Tone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger';

/** One tone and icon per status, the same on every screen. Codes are the backend's; unknown ones stay neutral. */
const STATUS: Record<string, [Tone, IconName]> = {
  // orders
  preorder: ['warning', 'calendar'],
  requested: ['info', 'send'],
  awaiting: ['warning', 'clock'],
  accepted: ['primary', 'check'],
  preparing: ['primary', 'box'],
  ontheway: ['info', 'truck'],
  delivered: ['success', 'checkCircle'],
  cancelled: ['neutral', 'xCircle'],
  rejected: ['danger', 'ban'],
  // visits
  checked_in: ['info', 'clock'],
  open: ['info', 'clock'],
  completed: ['success', 'checkCircle'],
  verified: ['success', 'checkCircle'],
  flagged: ['warning', 'alert'],
  next: ['info', 'right'],
  planned: ['neutral', 'calendar'],
  // requests, plans and offers
  draft: ['neutral', 'clipboard'],
  submitted: ['warning', 'clock'],
  pending: ['warning', 'clock'],
  waiting: ['warning', 'clock'],
  approved: ['success', 'checkCircle'],
  confirmed: ['success', 'checkCircle'],
  sent: ['success', 'send'],
  sent_back: ['danger', 'repeat'],
  received: ['success', 'inbox'],
  resolved: ['success', 'checkCircle'],
  declined: ['danger', 'ban'],
  none: ['neutral', 'circle'],
};

export function statusLook(status: string): [Tone, IconName] {
  return STATUS[status] ?? ['neutral', 'circle'];
}

@Component({
  selector: 'app-status',
  imports: [Icon],
  templateUrl: './status.html',
  host: { '[class]': "'chip ' + look()[0]" },
})
export class StatusChip {
  readonly status = input.required<string>();
  readonly label = input.required<string>();
  /** Set where the same code means something else, such as a plan sent back rather than rejected. */
  readonly tone = input<Tone>();
  protected readonly look = computed<[Tone, IconName]>(() => {
    const [tone, icon] = statusLook(this.status());
    return [this.tone() ?? tone, icon];
  });
}
