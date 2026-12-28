import { EmptyState, ErrorState, Skeleton } from '../../../shared/state/state';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { TeamVisit } from '../../../core/plans/plans.api';
import { formatDay } from '../../../core/rep/rep-view';
import { PlanWeek, RepApi, addDays, localDay, serverMessage, weekOf } from '../../../core/rep/rep.api';

/** The planned visits of the people below a manager for one week; the manager joins or leaves them. */
@Component({
  selector: 'app-join-visits',
  imports: [Button, Message, Tag, TPipe, EmptyState, ErrorState, Skeleton],
  templateUrl: './join-visits.html',
})
export class JoinVisits implements OnInit {
  private readonly api = inject(RepApi);
  private readonly i18n = inject(I18nService);
  private readonly me = inject(AuthService).session()?.userId ?? '';
  protected readonly weeks = signal<PlanWeek[]>([]);
  protected readonly weekStart = signal('');
  protected readonly visits = signal<TeamVisit[]>([]);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly days = computed(() => {
    const list = this.visits().filter((v) => !v.cancelled);
    return [...new Set(list.map((v) => v.day))].sort().map((day) => ({ day, visits: list.filter((v) => v.day === day).sort((a, b) => a.time.localeCompare(b.time)) }));
  });

  ngOnInit(): void {
    this.api.overview().subscribe({
      next: (o) => {
        this.weeks.set(o.weeks);
        this.open(weekOf(o.weeks, localDay())?.weekStart ?? o.weeks[0]?.weekStart ?? '');
      },
      error: () => this.failed.set(true),
    });
  }

  protected dayName(day: string): string { return formatDay(day, this.i18n.lang(), { weekday: 'long', day: 'numeric', month: 'short' }); }
  protected range(start: string): string {
    const short = (day: string) => formatDay(day, this.i18n.lang(), { day: 'numeric', month: 'short' });
    return `${short(start)} – ${short(addDays(start, 6))}`;
  }
  protected joined(v: TeamVisit): boolean { return v.participants.some((p) => p.userId === this.me); }
  protected full(v: TeamVisit): boolean { return v.visitType >= 3; }
  protected made(v: TeamVisit): boolean { return v.visitStatus === 'completed'; }

  open(weekStart: string): void {
    this.weekStart.set(weekStart);
    this.notice.set(null);
    this.load();
  }

  join(v: TeamVisit): void { this.run(this.api.joinVisit(v.itemId), 'join.joined'); }
  leave(v: TeamVisit): void { this.run(this.api.leaveVisit(v.itemId), 'join.left'); }

  private run(action: Observable<unknown>, okKey: string): void {
    this.busy.set(true);
    this.notice.set(null);
    action.subscribe({
      next: () => { this.busy.set(false); this.notice.set({ severity: 'success', text: this.i18n.t(okKey) }); this.load(); },
      error: (e) => { this.busy.set(false); this.notice.set({ severity: 'error', text: serverMessage(e, this.i18n.t('orders.err.failed')) }); this.load(); },
    });
  }

  protected load(): void {
    if (!this.weekStart()) return;
    this.api.teamVisits(this.weekStart()).subscribe({
      next: (v) => { this.visits.set(v); this.loaded.set(true); this.failed.set(false); },
      error: () => this.failed.set(true),
    });
  }
}
