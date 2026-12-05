import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../admin/admin.api';
import { AppConfigService } from '../config/app-config.service';

export type AvailabilityOverride = 'auto' | 'available' | 'unavailable';

export interface Product {
  id: string;
  code: string;
  lineId: string;
  nameEn: string;
  nameAr: string;
  dose: string | null;
  pack: string | null;
  pharmacyPrice: number;
  publicPrice: number;
  productDiscountPct: number;
  descriptionEn: string | null;
  descriptionAr: string | null;
  useEn: string | null;
  useAr: string | null;
  howToEn: string | null;
  howToAr: string | null;
  storageEn: string | null;
  storageAr: string | null;
  availabilityOverride: AvailabilityOverride;
  active: boolean;
  /** Derived by the server from stock and the manual override. */
  preOrder: boolean;
  availableStock: number | null;
}

/** The fields an edit sends. The availability override has its own call and permission. */
export type ProductInput = Omit<Product, 'id' | 'availabilityOverride' | 'preOrder' | 'availableStock'>;

export interface ProductFilter {
  lineId?: string | null;
  search?: string;
  includeInactive?: boolean;
  skip?: number;
  take?: number;
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly root = inject(AppConfigService).value.apiBaseUrl;

  list(f: ProductFilter): Observable<Page<Product>> {
    let params = new HttpParams().set('skip', f.skip ?? 0).set('take', f.take ?? 20);
    if (f.lineId) params = params.set('lineId', f.lineId);
    if (f.search?.trim()) params = params.set('search', f.search.trim());
    if (f.includeInactive) params = params.set('includeInactive', true);
    return this.http.get<Page<Product>>(`${this.root}/catalog/products`, { params });
  }

  create(input: ProductInput): Observable<Product> {
    return this.http.post<Product>(`${this.root}/admin/products`, input);
  }

  update(id: string, input: ProductInput): Observable<Product> {
    return this.http.put<Product>(`${this.root}/admin/products/${id}`, input);
  }

  setAvailability(id: string, value: AvailabilityOverride): Observable<Product> {
    return this.http.put<Product>(`${this.root}/admin/products/${id}/availability`, { value });
  }
}
