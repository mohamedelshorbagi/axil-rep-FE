import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi, LinkedPharmacy } from '../../core/doctors/doctors.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { Named, named } from '../../core/rep/rep-view';
import { DoctorRequest, RepApi, RepVisit } from '../../core/rep/rep.api';

/** One doctor: profile, visiting rules, linked pharmacies, requests and past visits; start a visit here or at a pharmacy. */
@Component({
  selector: 'app-rep-doctor',
  imports: [DatePipe, RouterLink, Message, Tag, TPipe],
  template: `
    @if (failed()) { <p-message severity="error" data-testid="error">{{ 'orders.err.failed' | t }}</p-message> }
    @if (doctor(); as d) {
      <header class="page-head">
        <div><h1>{{ d.fullName }}</h1><p class="muted" data-testid="summary-line">{{ summary() }}</p></div>
        <div class="head-actions">
          <a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ doctorId: d.id, name: d.fullName }" data-testid="check-in">{{ 'rep.checkIn' | t }}</a>
        </div>
      </header>

      <div class="rp-halves">
        <section class="rp-card">
          <header><h2>{{ 'rep.doctors.profile' | t }}</h2></header>
          <dl class="rp-kv">
            @if (d.title) { <dt>{{ 'rep.doctors.titleField' | t }}</dt><dd>{{ d.title }}</dd> }
            @if (specialty()) { <dt>{{ 'rep.col.specialty' | t }}</dt><dd>{{ specialty() }}</dd> }
            @if (visitClass()) { <dt>{{ 'rep.col.class' | t }}</dt><dd>{{ visitClass() }}</dd> }
            <dt>{{ 'rep.doctors.prescriber' | t }}</dt><dd>{{ (d.isPrescriber ? 'rep.yes' : 'rep.no') | t }}</dd>
            @if (d.patientsPerWeek !== null) { <dt>{{ 'rep.doctors.patients' | t }}</dt><dd><bdi dir="ltr">{{ d.patientsPerWeek }}</bdi></dd> }
            @if (d.phone) { <dt>{{ 'rep.doctors.phone' | t }}</dt><dd><a [href]="'tel:' + d.phone"><bdi dir="ltr">{{ d.phone }}</bdi></a></dd> }
          </dl>
        </section>

        <section class="rp-card">
          <header><h2>{{ 'rep.doctors.rules' | t }}</h2></header>
          <dl class="rp-kv">
            @if (d.clinicAddress) { <dt>{{ 'rep.doctors.address' | t }}</dt><dd>{{ d.clinicAddress }}</dd> }
            @if (d.visitDays?.length) {
              <dt>{{ 'rep.doctors.days' | t }}</dt><dd>@for (n of d.visitDays; track n) { <span class="day">{{ 'rep.weekday.' + (n % 7) | t }}</span> }</dd>
            }
            @if (d.visitFrom) { <dt>{{ 'rep.doctors.hours' | t }}</dt><dd><bdi dir="ltr">{{ d.visitFrom }} – {{ d.visitTo }}</bdi></dd> }
          </dl>
          @for (r of openRequests(); track r.id) {
            <div class="rp-callout">{{ 'rep.doctors.openRequest' | t }}: {{ r.details || ('rep.kind.' + r.kind | t) }}</div>
          }
        </section>
      </div>

      <section class="rp-card">
        <header><h2>{{ 'rep.pharmacies' | t }}</h2></header>
        @if (pharmacies().length > 0) {
          <div class="rp-scroll">
            <table class="rp-table">
              <thead><tr><th>{{ 'rep.pharmacy' | t }}</th><th>{{ 'rep.col.code' | t }}</th><th>{{ 'rep.col.area' | t }}</th><th></th></tr></thead>
              <tbody>
                @for (p of pharmacies(); track p.pharmacyId) {
                  <tr data-testid="pharmacy">
                    <td><strong>{{ p.name }}</strong></td>
                    <td><bdi dir="ltr">{{ p.systemCode }}</bdi></td>
                    <td><p-tag [severity]="p.appRegistered ? 'success' : 'secondary'" [value]="(p.appRegistered ? 'rep.doctors.inApp' : 'rep.doctors.notInApp') | t" /></td>
                    <td class="num"><a class="rp-link-btn" routerLink="/rep/check-in" [queryParams]="{ pharmacyId: p.pharmacyId, name: p.name }">{{ 'rep.doctors.visitPharmacy' | t }}</a></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <p class="muted">{{ 'rep.doctors.noPharmacies' | t }}</p> }
      </section>

      <div class="rp-halves">
        <section class="rp-card">
          <header><h2>{{ 'rep.doctors.requests' | t }}</h2></header>
          @for (r of requests(); track r.id) {
            <div class="rp-item" data-testid="request">
              <span><strong>{{ 'rep.kind.' + r.kind | t }}</strong><small>{{ r.details }}</small>@if (r.response) { <small>{{ r.response }}</small> }</span>
              <p-tag [severity]="r.status === 'resolved' ? 'success' : r.status === 'declined' ? 'danger' : 'info'" [value]="'rep.request.' + r.status | t" />
            </div>
          } @empty { <p class="muted">{{ 'rep.doctors.noRequests' | t }}</p> }
        </section>

        <section class="rp-card">
          <header><h2>{{ 'rep.doctors.history' | t }}</h2></header>
          @for (v of visits(); track v.id) {
            <a class="rp-item" [routerLink]="['/rep/visits', v.id]" data-testid="visit">
              <span><bdi dir="ltr">{{ v.createdAt | date: 'mediumDate' }}</bdi></span><small>{{ 'visits.status.' + v.status | t }}</small>
            </a>
          } @empty { <p class="muted">{{ 'visits.empty' | t }}</p> }
        </section>
      </div>
    }
  `,
  styles: `.day { display: inline-block; margin-inline-end: 0.5rem; }`,
})
export class RepDoctorProfile implements OnInit {
  private readonly api = inject(RepApi);
  private readonly doctorsApi = inject(DoctorsApi);
  private readonly i18n = inject(I18nService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly pharmacies = signal<LinkedPharmacy[]>([]);
  protected readonly requests = signal<DoctorRequest[]>([]);
  protected readonly visits = signal<RepVisit[]>([]);
  private readonly specialties = signal<Named[]>([]);
  private readonly classes = signal<Named[]>([]);
  protected readonly failed = signal(false);

  protected readonly specialty = computed(() => named(this.specialties(), this.doctor()?.specialtyId ?? null, this.i18n.lang()));
  protected readonly visitClass = computed(() => named(this.classes(), this.doctor()?.classId ?? null, this.i18n.lang()));
  protected readonly summary = computed(() => [this.doctor()?.title, this.specialty(), this.visitClass()].filter(Boolean).join(' · '));
  protected readonly openRequests = computed(() => this.requests().filter((r) => r.status !== 'resolved' && r.status !== 'declined'));

  ngOnInit(): void {
    const error = () => this.failed.set(true);
    this.api.doctor(this.id).subscribe({ next: (d) => this.doctor.set(d), error });
    this.api.names('specialties').subscribe({ next: (x) => this.specialties.set(x), error: () => undefined });
    this.api.names('classes').subscribe({ next: (x) => this.classes.set(x), error: () => undefined });
    this.doctorsApi.pharmacies(this.id).subscribe({ next: (p) => this.pharmacies.set(p), error });
    this.api.requests().subscribe({ next: (p) => this.requests.set(p.items.filter((r) => r.doctorId === this.id)), error });
    this.api.visits({ doctorId: this.id }, 20).subscribe({ next: (p) => this.visits.set(p.items), error });
  }
}
