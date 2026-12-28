import { EmptyState, ErrorState } from '../../../shared/state/state';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Tag } from 'primeng/tag';
import { Doctor, DoctorsApi, LinkedPharmacy } from '../../../core/doctors/doctors.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { Named, named } from '../../../core/rep/rep-view';
import { DoctorRequest, RepApi, RepVisit } from '../../../core/rep/rep.api';

/** One doctor: profile, visiting rules, linked pharmacies, requests and past visits; start a visit here or at a pharmacy. */
@Component({
  selector: 'app-rep-doctor',
  imports: [DatePipe, RouterLink, Tag, TPipe, EmptyState, ErrorState],
  templateUrl: './doctor-profile.html',
  styleUrl: './doctor-profile.scss',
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
