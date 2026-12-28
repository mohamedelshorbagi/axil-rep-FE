import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface DoctorFrequency {
  doctorId: string; name: string; visits: number; single: number; double: number; triple: number;
  byEmployee: { userId: string; name: string; visits: number }[];
}
export interface FrequencyReport { month: string; doctors: DoctorFrequency[] }

@Injectable({ providedIn: 'root' })
export class FrequencyApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(AppConfigService).value.apiBaseUrl;

  private params(month: string, userId: string): HttpParams {
    let p = new HttpParams().set('month', month);
    if (userId) p = p.set('userId', userId);
    return p;
  }

  report(month: string, userId: string): Observable<FrequencyReport> { return this.http.get<FrequencyReport>(`${this.base}/frequency`, { params: this.params(month, userId) }); }
  xlsx(month: string, userId: string, lang: string): Observable<Blob> {
    return this.http.get(`${this.base}/frequency`, { params: this.params(month, userId).set('format', 'xlsx').set('lang', lang), responseType: 'blob' });
  }
  /** The path of the printable page; the print service adds the language. */
  printPath(month: string, userId: string): string { return `/frequency?${this.params(month, userId).set('format', 'html')}`; }
}
