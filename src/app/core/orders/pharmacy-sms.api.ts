import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/** Which SMS a pharmacy receives. Each switch is separate. */
export interface PharmacySmsSwitches { specialDiscount: boolean; offers: boolean; points: boolean }
export const SMS_SWITCH_KEYS = ['specialDiscount', 'offers', 'points'] as const;
export type SmsSwitchKey = (typeof SMS_SWITCH_KEYS)[number];

/** True when the two sets differ (so Save is worth enabling). */
export const switchesChanged = (a: PharmacySmsSwitches, b: PharmacySmsSwitches): boolean => SMS_SWITCH_KEYS.some((k) => a[k] !== b[k]);

@Injectable({ providedIn: 'root' })
export class PharmacySmsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  get(pharmacyId: string): Observable<PharmacySmsSwitches> { return this.http.get<PharmacySmsSwitches>(`${this.base}/pharmacies/${pharmacyId}/sms-switches`); }
  set(pharmacyId: string, s: PharmacySmsSwitches): Observable<PharmacySmsSwitches> { return this.http.put<PharmacySmsSwitches>(`${this.base}/pharmacies/${pharmacyId}/sms-switches`, s); }
}
