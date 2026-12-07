import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi, LinkedPharmacy } from '../../core/doctors/doctors.api';
import { TPipe } from '../../core/i18n/t.pipe';
import { DoctorRequest, RepApi, RepVisit } from '../../core/rep/rep.api';

/** One doctor: when to visit, the linked pharmacies, requests and past visits; start a visit here or at a pharmacy. */
@Component({
  selector: 'app-rep-doctor',
  imports: [DatePipe, RouterLink, Message, Tag, TPipe],
  template: `
    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (doctor(); as d) {
      <header class="page-head">
        <div><h1>{{ d.fullName }}</h1><p class="muted">{{ d.title }}</p></div>
        <div class="head-actions">
          <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ doctorId: d.id, name: d.fullName }" data-testid="check-in">{{ 'rep.checkIn' | t }}</a>
        </div>
      </header>
      <section class="rp-panel">
        <p>{{ d.clinicAddress }}</p>
        @if (d.phone) { <p><a [href]="'tel:' + d.phone"><bdi dir="ltr">{{ d.phone }}</bdi></a></p> }
        @if (d.visitDays?.length) {
          <p><span class="muted">{{ 'rep.doctors.days' | t }}:</span> @for (n of d.visitDays; track n) { <span class="day">{{ 'rep.weekday.' + (n % 7) | t }}</span> }</p>
        }
        @if (d.visitFrom) { <p><span class="muted">{{ 'rep.doctors.hours' | t }}:</span> <bdi dir="ltr">{{ d.visitFrom }} – {{ d.visitTo }}</bdi></p> }
        @if (d.patientsPerWeek !== null) { <p><span class="muted">{{ 'rep.doctors.patients' | t }}:</span> <bdi dir="ltr">{{ d.patientsPerWeek }}</bdi></p> }
      </section>

      <section class="rp-panel">
        <h2>{{ 'rep.pharmacies' | t }}</h2>
        @for (p of pharmacies(); track p.pharmacyId) {
          <div class="rp-line" data-testid="pharmacy">
            <strong>{{ p.name }}</strong><bdi class="muted" dir="ltr">{{ p.systemCode }}</bdi><span class="rp-end"></span>
            <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ pharmacyId: p.pharmacyId, name: p.name }">{{ 'rep.doctors.visitPharmacy' | t }}</a>
          </div>
        } @empty { <p class="muted">{{ 'rep.doctors.noPharmacies' | t }}</p> }
      </section>

      <section class="rp-panel">
        <h2>{{ 'rep.doctors.requests' | t }}</h2>
        @for (r of requests(); track r.id) {
          <div class="rp-line" data-testid="request">
            <strong>{{ 'rep.kind.' + r.kind | t }}</strong><span>{{ r.details }}</span><span class="rp-end"></span>
            <p-tag [severity]="r.status === 'resolved' ? 'success' : r.status === 'declined' ? 'danger' : 'info'" [value]="'rep.request.' + r.status | t" />
            @if (r.response) { <span class="muted">{{ r.response }}</span> }
          </div>
        } @empty { <p class="muted">{{ 'rep.doctors.noRequests' | t }}</p> }
      </section>

      <section class="rp-panel">
        <h2>{{ 'rep.doctors.history' | t }}</h2>
        @for (v of visits(); track v.id) {
          <div class="rp-line" data-testid="visit">
            <bdi dir="ltr">{{ v.createdAt | date: 'mediumDate' }}</bdi><span class="rp-end"></span>
            <a [routerLink]="['/rep/visits', v.id]">{{ 'visits.status.' + v.status | t }}</a>
          </div>
        } @empty { <p class="muted">{{ 'visits.empty' | t }}</p> }
      </section>
    }
  `,
  styles: `.day { display: inline-block; margin-inline-end: 0.5rem; }`,
})
export class RepDoctorProfile implements OnInit {
  private readonly api = inject(RepApi);
  private readonly doctorsApi = inject(DoctorsApi);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly pharmacies = signal<LinkedPharmacy[]>([]);
  protected readonly requests = signal<DoctorRequest[]>([]);
  protected readonly visits = signal<RepVisit[]>([]);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    const error = () => this.failed.set(true);
    this.api.doctor(this.id).subscribe({ next: (d) => this.doctor.set(d), error });
    this.doctorsApi.pharmacies(this.id).subscribe({ next: (p) => this.pharmacies.set(p), error });
    this.api.requests().subscribe({ next: (p) => this.requests.set(p.items.filter((r) => r.doctorId === this.id)), error });
    this.api.visits({ doctorId: this.id }, 20).subscribe({ next: (p) => this.visits.set(p.items), error });
  }
}
