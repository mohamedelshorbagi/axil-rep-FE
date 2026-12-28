import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Icon } from '../icon/icon';

export interface FilterField {
  /** Property of the target that holds the filter. */
  key: string;
  /** Translation key shown on the chip. */
  label: string;
  /** Turns a stored value (an id, a code) into the words the screen shows for it. */
  text?: (value: unknown) => string | undefined;
}

type Values = Record<string, unknown>;
interface SavedFilter {
  name: string;
  values: Values;
}

/**
 * Chips for the filters in use, and named filter sets kept in this browser for the signed-in user. It reads and
 * writes the screen's own filter properties and then asks the screen to search again; it sends nothing itself.
 */
@Component({
  selector: 'app-saved-filters',
  imports: [FormsModule, Icon, TPipe],
  templateUrl: './saved-filters.html',
  styleUrl: './saved-filters.scss',
})
export class SavedFilters {
  readonly key = input.required<string>();
  readonly target = input.required<object>();
  readonly fields = input.required<readonly FilterField[]>();
  readonly changed = output<void>();

  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly version = signal(0);

  protected readonly naming = signal(false);
  protected name = '';

  protected readonly saved = computed(() => {
    this.version();
    try {
      const v = JSON.parse(localStorage.getItem(this.storageKey()) ?? '[]') as SavedFilter[];
      return Array.isArray(v) ? v.filter((s) => s?.name && s.values) : [];
    } catch {
      return [];
    }
  });

  /** Read on every check: the screen's filters are plain properties. */
  protected chips(): { key: string; text: string }[] {
    const values = this.target() as Values;
    return this.fields().flatMap((f) => {
      const value = values[f.key];
      if (value === '' || value === null || value === undefined || value === false) return [];
      const label = this.i18n.t(f.label);
      return [{ key: f.key, text: value === true ? label : `${label}: ${f.text?.(value) ?? value}` }];
    });
  }

  protected remove(key: string): void {
    const values = this.target() as Values;
    const was = values[key];
    values[key] = typeof was === 'boolean' ? false : typeof was === 'string' ? '' : null;
    this.changed.emit();
  }

  protected save(): void {
    const name = this.name.trim();
    if (!name) return;
    const values = this.target() as Values;
    const set = { name, values: Object.fromEntries(this.fields().map((f) => [f.key, values[f.key]])) };
    this.store([...this.saved().filter((s) => s.name !== name), set]);
    this.naming.set(false);
    this.name = '';
  }

  protected use(set: SavedFilter): void {
    const values = this.target() as Values;
    for (const f of this.fields()) if (f.key in set.values) values[f.key] = set.values[f.key];
    this.changed.emit();
  }

  protected forget(name: string): void {
    this.store(this.saved().filter((s) => s.name !== name));
  }

  private storageKey(): string {
    return `axil.filters.${this.auth.session()?.name ?? ''}.${this.key()}`;
  }

  private store(sets: SavedFilter[]): void {
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify(sets));
    } catch {
      // not persisted
    }
    this.version.update((v) => v + 1);
  }
}
