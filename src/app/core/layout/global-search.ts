import { Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Params, Router } from '@angular/router';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap, timer } from 'rxjs';
import { Icon, IconName } from '../../shared/icon';
import { CatalogApi } from '../catalog/catalog.api';
import { DoctorsApi } from '../doctors/doctors.api';
import { I18nService } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { DeskApi } from '../orders/desk.api';
import { MenuItem } from './menu';

export interface SearchResult {
  /** Translation key of the heading the result sits under. */
  group: string;
  label: string;
  hint: string;
  icon: IconName;
  route: string;
  queryParams?: Params;
}

const PER_SOURCE = 5;

/**
 * The top bar's search. It finds screens of the user's own menu and, for screens the user can open,
 * records through the same list endpoints those screens use. There is no separate search endpoint.
 */
@Component({
  selector: 'app-global-search',
  imports: [Icon, TPipe],
  host: { '(document:click)': 'onOutside($event)' },
  template: `
    <div class="box">
      <app-icon name="search" />
      <input
        type="search"
        role="combobox"
        autocomplete="off"
        aria-controls="search-results"
        aria-autocomplete="list"
        [attr.aria-expanded]="open()"
        [attr.aria-activedescendant]="open() && results().length ? 'sr-' + active() : null"
        [attr.aria-label]="'search.placeholder' | t"
        [placeholder]="'search.placeholder' | t"
        [value]="query()"
        (input)="onInput($any($event.target).value)"
        (focus)="open.set(!!query().trim())"
        (keydown)="onKey($event)"
        data-testid="global-search"
      />
    </div>
    @if (open()) {
      <div class="panel" id="search-results" role="listbox">
        @for (r of results(); track r.group + r.label + r.hint; let i = $index) {
          @if (i === 0 || results()[i - 1].group !== r.group) { <small>{{ r.group | t }}</small> }
          <button type="button" role="option" [id]="'sr-' + i" [class.on]="i === active()" [attr.aria-selected]="i === active()" (click)="choose(r)" data-testid="search-result">
            <app-icon [name]="r.icon" />
            <span class="label">{{ r.label }}</span>
            <span class="hint">{{ r.hint }}</span>
          </button>
        }
        @if (busy()) { <p>{{ 'search.searching' | t }}</p> }
        @else if (!results().length) { <p data-testid="search-empty">{{ 'search.none' | t }}</p> }
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; inline-size: 22rem; max-inline-size: 100%; }
    .box { display: flex; align-items: center; gap: 0.5rem; block-size: 38px; padding-inline: 0.75rem; border: 1px solid var(--line); border-radius: 9px; background: var(--canvas); color: var(--ink6); }
    .box:focus-within { border-color: var(--p6); }
    input { flex: 1; min-inline-size: 0; border: 0; outline: 0; background: none; color: var(--ink); font-size: 0.87rem; }
    .panel { position: absolute; z-index: 40; inset-block-start: calc(100% + 6px); inset-inline-start: 0; inline-size: 100%; max-block-size: 70vh; overflow-y: auto; padding: 0.35rem; border: 1px solid var(--line); border-radius: 12px; background: var(--surf); box-shadow: 0 16px 32px -12px rgb(15 23 42 / 0.3); }
    small { display: block; padding: 0.45rem 0.55rem 0.2rem; font-size: 0.75rem; color: var(--ink6); }
    button { display: flex; align-items: center; gap: 0.6rem; inline-size: 100%; padding: 0.45rem 0.55rem; text-align: start; border: 0; border-radius: 8px; background: none; color: var(--ink); font-size: 0.9rem; cursor: pointer; }
    button.on, button:hover { background: var(--p0); }
    .label { flex: 1; min-inline-size: 0; }
    .hint { font-size: 0.78rem; color: var(--ink6); }
    p { margin: 0; padding: 0.6rem; font-size: 0.85rem; color: var(--ink6); }
  `,
})
export class GlobalSearch {
  /** The menu items this user can see: they decide what may be searched. */
  readonly menu = input.required<readonly MenuItem[]>();

  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly doctors = inject(DoctorsApi);
  private readonly catalog = inject(CatalogApi);
  private readonly desk = inject(DeskApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly terms = new Subject<string>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly active = signal(0);
  private readonly records = signal<SearchResult[]>([]);

  private readonly pages = computed<SearchResult[]>(() => {
    const q = this.query().trim().toLocaleLowerCase();
    if (!q) return [];
    return this.menu()
      .filter((m) => this.i18n.t(m.labelKey).toLocaleLowerCase().includes(q))
      .slice(0, PER_SOURCE)
      .map((m) => ({ group: 'search.pages', label: this.i18n.t(m.labelKey), hint: '', icon: m.icon ?? 'dashboard', route: m.route }));
  });

  protected readonly results = computed(() => [...this.pages(), ...this.records()]);

  constructor() {
    this.terms
      .pipe(
        switchMap((term) => timer(250).pipe(switchMap(() => this.lookUp(term)))),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((found) => {
        this.records.set(found);
        this.busy.set(false);
      });
  }

  protected onInput(value: string): void {
    this.query.set(value);
    this.records.set([]);
    this.active.set(0);
    const term = value.trim();
    this.open.set(!!term);
    this.busy.set(!!term);
    this.terms.next(term);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'Escape') {
      this.open.set(false);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count) {
      event.preventDefault();
      this.active.update((i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
    } else if (event.key === 'Enter' && this.open() && count) {
      event.preventDefault();
      this.choose(this.results()[this.active()]);
    }
  }

  protected choose(result: SearchResult): void {
    this.open.set(false);
    this.busy.set(false);
    this.query.set('');
    this.records.set([]);
    this.terms.next('');
    void this.router.navigate([result.route], { queryParams: result.queryParams });
  }

  protected onOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  private can(route: string): boolean {
    return this.menu().some((m) => m.route === route);
  }

  /** A source that fails contributes nothing; the others still answer. */
  private lookUp(term: string): Observable<SearchResult[]> {
    const sources: Observable<SearchResult[]>[] = [];
    const quiet = (s: Observable<SearchResult[]>) => s.pipe(catchError(() => of([] as SearchResult[])));
    const orderNo = /^#?(\d{1,9})$/.exec(term)?.[1];

    if (orderNo && this.can('/desk')) {
      sources.push(quiet(this.desk.list({ status: null, orderNo: Number(orderNo), skip: 0, take: PER_SOURCE }).pipe(
        map((page) => page.items.map((o): SearchResult => ({
          group: 'search.orders',
          label: `#${o.orderNo}`,
          hint: this.i18n.t(`order.status.${o.status}`),
          icon: 'clipboard',
          route: '/desk',
          queryParams: { orderNo: o.orderNo },
        }))),
      )));
    }
    if (term.length >= 2 && this.can('/doctors')) {
      const filters = { search: term, areaId: '', specialtyId: '', classId: '', repId: '', unassigned: false, includeInactive: false };
      sources.push(quiet(this.doctors.list(filters, 0, PER_SOURCE).pipe(
        map((page) => page.items.map((d): SearchResult => ({
          group: 'search.doctors', label: d.fullName, hint: d.code ?? '', icon: 'users', route: '/doctors', queryParams: { search: d.fullName },
        }))),
      )));
    }
    if (term.length >= 2 && this.can('/catalog/products')) {
      sources.push(quiet(this.catalog.list({ search: term, skip: 0, take: PER_SOURCE }).pipe(
        map((page) => page.items.map((p): SearchResult => {
          const name = this.i18n.lang() === 'ar' ? p.nameAr : p.nameEn;
          return { group: 'search.products', label: name, hint: '', icon: 'pill', route: '/catalog/products', queryParams: { search: name } };
        })),
      )));
    }
    return sources.length ? forkJoin(sources).pipe(map((lists) => lists.flat())) : of([]);
  }
}
