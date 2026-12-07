import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { GeoService, Position } from '../../core/rep/geo.service';
import { MAX_REASON, RepApi, serverMessage } from '../../core/rep/rep.api';

/**
 * Check in at a doctor or a pharmacy. The position is the browser's; the server decides whether it is inside the
 * zone. When it is not, it asks for a reason, and the same check-in is sent again with it.
 */
@Component({
  selector: 'app-rep-check-in',
  imports: [FormsModule, RouterLink, Button, Message, Textarea, TPipe],
  template: `
    <header class="page-head"><div><h1>{{ 'rep.checkIn' | t }}</h1><p class="muted">{{ name }}</p></div></header>
    @if (!doctorId && !pharmacyId) {
      <p-message severity="warn" data-testid="no-place">{{ 'rep.checkin.noPlace' | t }}</p-message>
      <p><a routerLink="/rep/doctors">{{ 'menu.myDoctors' | t }}</a></p>
    } @else {
      <section class="rp-panel">
        @if (position(); as p) {
          <p data-testid="position">{{ 'rep.checkin.position' | t }} <bdi dir="ltr">{{ p.latitude }}, {{ p.longitude }}</bdi>
            @if (p.accuracyM !== null) { · ±<bdi dir="ltr">{{ p.accuracyM }}</bdi> {{ 'checkIns.meters' | t }} }</p>
        } @else if (locating()) {
          <p class="muted">{{ 'rep.checkin.locating' | t }}</p>
        } @else {
          <p-message severity="error" data-testid="no-position">{{ 'rep.checkin.noPosition' | t }}</p-message>
          <p-button size="small" severity="secondary" [label]="'rep.checkin.retry' | t" (onClick)="locate()" />
        }
        @if (error(); as e) { <p-message severity="warn" data-testid="refused">{{ e }}</p-message> }
        @if (askReason()) {
          <label class="rp-field">{{ 'rep.checkin.reason' | t }}
            <textarea pTextarea rows="3" [(ngModel)]="reason" [maxlength]="maxReason" data-testid="reason"></textarea>
          </label>
        }
        <div class="rp-row">
          <p-button [label]="'rep.checkIn' | t" [disabled]="busy() || !position() || (askReason() && !reason.trim())" (onClick)="send()" data-testid="send" />
        </div>
      </section>
    }
  `,
})
export class RepCheckIn implements OnInit {
  private readonly api = inject(RepApi);
  private readonly geo = inject(GeoService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly maxReason = MAX_REASON;
  protected readonly doctorId = this.query.get('doctorId');
  protected readonly pharmacyId = this.doctorId ? null : this.query.get('pharmacyId');
  protected readonly name = this.query.get('name') ?? '';
  protected readonly position = signal<Position | null>(null);
  protected readonly locating = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly askReason = signal(false);
  protected reason = '';
  /** One id for this check-in, so a repeated send is not a second visit. */
  private readonly clientVisitId = crypto.randomUUID();

  ngOnInit(): void { if (this.doctorId || this.pharmacyId) void this.locate(); }

  async locate(): Promise<void> {
    this.locating.set(true);
    try { this.position.set(await this.geo.current()); } catch { this.position.set(null); }
    this.locating.set(false);
  }

  send(): void {
    const p = this.position();
    if (!p) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.checkIn({
      clientVisitId: this.clientVisitId, doctorId: this.doctorId, pharmacyId: this.pharmacyId, planItemId: this.query.get('planItemId'), ...p,
      deviceTime: new Date().toISOString(), mockLocation: false, reason: this.reason.trim() || null,
    }).subscribe({
      next: (v) => void this.router.navigate(['/rep/visits', v.id]),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const text = serverMessage(e, this.i18n.t('orders.err.failed'));
        this.error.set(text);
        // the server's refusal for being outside the zone is the one that asks for a reason
        if (e.status === 400 && /reason/i.test(text)) this.askReason.set(true);
      },
    });
  }
}
