import { Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Params, Router } from '@angular/router';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap, timer } from 'rxjs';
import { Icon, IconName } from '../../../shared/icon/icon';
import { CatalogApi } from '../../catalog/catalog.api';
import { DoctorsApi } from '../../doctors/doctors.api';
import { I18nService } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';
import { DeskApi } from '../../orders/desk.api';
import { MenuItem } from '../menu';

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
  templateUrl: './global-search.html',
  styleUrl: './global-search.scss',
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
