import { Component, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Icon, IconName } from '../icon/icon';
import { TPipe } from '../../core/i18n/t.pipe';

/** Nothing to show, said plainly. */
@Component({ selector: 'app-empty', imports: [Icon], templateUrl: './empty.html', host: { class: 'empty-state' } })
export class EmptyState {
  readonly text = input.required<string>();
  readonly icon = input<IconName>('inbox');
}

/** A failed load, with a way to ask again. */
@Component({ selector: 'app-error', imports: [Button, Message, TPipe], templateUrl: './error.html', host: { class: 'error-state' } })
export class ErrorState {
  readonly text = input.required<string>();
  readonly retry = output<void>();
}

/** Placeholder rows while a list loads. */
@Component({ selector: 'app-skeleton', templateUrl: './skeleton.html', host: { class: 'skeleton', 'aria-busy': 'true', role: 'status' } })
export class Skeleton {
  protected readonly rows = [1, 2, 3, 4];
}
