import { Component, ElementRef, afterEveryRender, inject, input, signal } from '@angular/core';
import { TPipe } from '../../core/i18n/t.pipe';
import { Icon } from '../icon/icon';

interface Layout {
  hidden: number[];
  widths: Record<number, number>;
}

const MIN_WIDTH = 64;
const STEP = 16;

/**
 * Show, hide and resize the columns of a plain table. The choice is kept in this browser only. It works on the
 * cells the screen already renders, so the screen's own template and data stay as they are.
 */
@Component({
  selector: 'app-columns',
  imports: [Icon, TPipe],
  templateUrl: './columns.html',
  host: { class: 'col-tools', '(document:click)': 'onOutside($event)', '(keydown.escape)': 'open.set(false)' },
})
export class Columns {
  readonly table = input.required<HTMLTableElement>();
  readonly key = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private layout: Layout | null = null;

  protected readonly open = signal(false);
  protected readonly columns = signal<{ index: number; label: string; shown: boolean }[]>([]);

  constructor() {
    afterEveryRender(() => this.apply());
  }

  protected toggle(index: number): void {
    const layout = this.stored();
    const hidden = layout.hidden.includes(index) ? layout.hidden.filter((i) => i !== index) : [...layout.hidden, index];
    this.save({ ...layout, hidden });
  }

  protected onOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  private headers(): HTMLTableCellElement[] {
    return [...(this.table().tHead?.rows[0]?.cells ?? [])];
  }

  private apply(): void {
    const heads = this.headers();
    if (!heads.length) return;
    const { hidden, widths } = this.stored();
    const columns = heads.map((th, index) => ({ index, label: th.textContent?.trim() ?? '', shown: !hidden.includes(index) })).filter((c) => c.label);
    if (JSON.stringify(columns) !== JSON.stringify(this.columns())) this.columns.set(columns);
    for (const row of [...this.table().rows]) {
      // rows that span columns (empty, totals, details) are left alone
      if (row.cells.length !== heads.length) continue;
      [...row.cells].forEach((cell, i) => cell.classList.toggle('col-off', hidden.includes(i)));
    }
    heads.forEach((th, i) => {
      const width = widths[i] ? `${widths[i]}px` : '';
      if (th.style.minWidth !== width) Object.assign(th.style, { width, minWidth: width });
      if (th.textContent?.trim() && !th.querySelector('.col-resizer')) th.appendChild(this.resizer(th, i));
    });
  }

  /** A drag handle at the end of a header cell; arrow keys do the same from the keyboard. */
  private resizer(th: HTMLTableCellElement, index: number): HTMLElement {
    const handle = document.createElement('span');
    handle.className = 'col-resizer';
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', th.textContent?.trim() ?? '');
    const rtl = () => document.documentElement.dir === 'rtl';
    const set = (width: number) => {
      const layout = this.stored();
      this.save({ ...layout, widths: { ...layout.widths, [index]: Math.max(MIN_WIDTH, Math.round(width)) } });
      this.apply();
    };
    handle.addEventListener('pointerdown', (down) => {
      down.preventDefault();
      const start = th.getBoundingClientRect().width;
      const move = (e: PointerEvent) => set(start + (e.clientX - down.clientX) * (rtl() ? -1 : 1));
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const wider = (e.key === 'ArrowRight') !== rtl();
      set(th.getBoundingClientRect().width + (wider ? STEP : -STEP));
    });
    return handle;
  }

  private stored(): Layout {
    if (this.layout) return this.layout;
    try {
      const v = JSON.parse(localStorage.getItem(`axil.columns.${this.key()}`) ?? 'null') as Partial<Layout> | null;
      this.layout = { hidden: Array.isArray(v?.hidden) ? v.hidden : [], widths: v?.widths ?? {} };
    } catch {
      this.layout = { hidden: [], widths: {} };
    }
    return this.layout;
  }

  private save(layout: Layout): void {
    this.layout = layout;
    try {
      localStorage.setItem(`axil.columns.${this.key()}`, JSON.stringify(layout));
    } catch {
      // not persisted
    }
    this.apply();
  }
}
