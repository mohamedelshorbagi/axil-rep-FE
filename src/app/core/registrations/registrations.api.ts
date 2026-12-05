import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../admin/admin.api';
import { AppConfigService } from '../config/app-config.service';

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';
export type DocumentKind = 'license' | 'commercial_register' | 'tax_card' | 'other';

export interface RegistrationDocument {
  id: string;
  kind: DocumentKind;
  fileName: string | null;
}

export interface RegistrationRequest {
  id: string;
  pharmacyId: string | null;
  requestedCode: string | null;
  name: string | null;
  ownerName: string | null;
  phone: string;
  licenseNo: string | null;
  commercialRegister: string | null;
  taxNo: string | null;
  areaId: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: RegistrationStatus;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  documents: RegistrationDocument[];
}

export interface RegistrationListItem {
  request: RegistrationRequest;
  possibleMatch: boolean;
}

export interface PharmacyMatch {
  id: string;
  systemCode: string;
  name: string;
  phone: string | null;
  address: string | null;
  matchedOn: string[];
}

export interface RegistrationDetail {
  request: RegistrationRequest;
  matches: PharmacyMatch[];
  requestedPharmacy: PharmacyMatch | null;
}

export interface AcceptResult {
  detail: RegistrationDetail;
  pharmacyId: string;
  systemCode: string;
  passwordLinkSent: boolean;
}

export interface RejectResult {
  detail: RegistrationDetail;
  smsSent: boolean;
}

export interface RegistrationStatusView {
  id: string;
  status: RegistrationStatus;
  reason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PublicArea {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
}

/** What the pharmacy fills in. Either `requestedCode` (an existing pharmacy) or the new pharmacy's details. */
export interface RegistrationForm {
  phone: string;
  requestedCode: string;
  name: string;
  ownerName: string;
  licenseNo: string;
  commercialRegister: string;
  taxNo: string;
  areaId: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface RegistrationFiles {
  license: File | null;
  commercialRegister: File | null;
  taxCard: File | null;
  other: File[];
}

export interface RegistrationFilter {
  status?: RegistrationStatus | '';
  search?: string;
  skip?: number;
  take?: number;
}

@Injectable({ providedIn: 'root' })
export class RegistrationsApi {
  private readonly http = inject(HttpClient);
  private readonly root = inject(AppConfigService).value.apiBaseUrl;

  // ---- public ----
  areas(): Observable<PublicArea[]> {
    return this.http.get<PublicArea[]>(`${this.root}/public/registrations/areas`);
  }

  submit(form: RegistrationForm, files: RegistrationFiles): Observable<RegistrationStatusView> {
    const body = new FormData();
    body.set('phone', form.phone.trim());
    if (form.requestedCode.trim()) {
      body.set('requestedCode', form.requestedCode.trim());
    } else {
      for (const k of ['name', 'ownerName', 'licenseNo', 'commercialRegister', 'taxNo', 'areaId', 'address'] as const) body.set(k, form[k].trim());
      if (form.latitude !== null && form.longitude !== null) {
        body.set('latitude', String(form.latitude));
        body.set('longitude', String(form.longitude));
      }
      // The server reads the text field and the file field both called "commercialRegister"; append keeps the two entries (set would replace the text).
      if (files.license) body.append('license', files.license);
      if (files.commercialRegister) body.append('commercialRegister', files.commercialRegister);
      if (files.taxCard) body.append('taxCard', files.taxCard);
      for (const f of files.other) body.append('other', f);
    }
    return this.http.post<RegistrationStatusView>(`${this.root}/public/registrations`, body);
  }

  status(id: string, phone: string): Observable<RegistrationStatusView> {
    return this.http.get<RegistrationStatusView>(`${this.root}/public/registrations/${id}`, { params: new HttpParams().set('phone', phone) });
  }

  // ---- staff ----
  list(f: RegistrationFilter): Observable<Page<RegistrationListItem>> {
    let params = new HttpParams().set('skip', f.skip ?? 0).set('take', f.take ?? 20);
    if (f.status) params = params.set('status', f.status);
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    return this.http.get<Page<RegistrationListItem>>(`${this.root}/admin/registrations`, { params });
  }

  detail(id: string): Observable<RegistrationDetail> {
    return this.http.get<RegistrationDetail>(`${this.root}/admin/registrations/${id}`);
  }

  /** The file as a blob: the download needs the sign-in header, so a plain link cannot be used. */
  document(requestId: string, documentId: string): Observable<Blob> {
    return this.http.get(`${this.root}/admin/registrations/${requestId}/documents/${documentId}`, { responseType: 'blob' });
  }

  accept(id: string, body: { pharmacyId?: string | null; newCode?: string | null }): Observable<AcceptResult> {
    return this.http.post<AcceptResult>(`${this.root}/admin/registrations/${id}/accept`, body);
  }

  reject(id: string, reason: string, sendSms: boolean): Observable<RejectResult> {
    return this.http.post<RejectResult>(`${this.root}/admin/registrations/${id}/reject`, { reason, sendSms });
  }
}
