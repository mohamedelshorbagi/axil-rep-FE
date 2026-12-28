import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService, ModuleInfo } from '../config/app-config.service';

export interface Scope {
  type: string;
  ref: string | null;
}

export interface UserSummary {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  locale: 'en' | 'ar';
  isActive: boolean;
  mustSetPassword: boolean;
  managerId: string | null;
  lastLoginAt: string | null;
  roles: string[];
  scopes: Scope[];
}

export interface HierarchyMember {
  id: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  managerId: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface RoleInfo {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  hierarchy: string;
  permissions: string[];
}

export interface PermissionInfo {
  code: string;
  description: string;
}

export interface AuditEntry {
  id: number;
  occurredAt: string;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  ip: string | null;
}

export interface UserForm {
  fullName: string;
  email: string | null;
  phone: string | null;
  locale: 'en' | 'ar';
  managerId: string | null;
}

export interface AuditFilter {
  entityType?: string;
  action?: string;
  from?: string;
  to?: string;
  skip?: number;
  take?: number;
}

/** The admin endpoints of the backend (users, roles, modules, audit log). All need the matching permission. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly root = inject(AppConfigService).value.apiBaseUrl;
  private readonly base = `${this.root}/admin`;

  listUsers(search: string, active: boolean | null, skip: number, take: number): Observable<Page<UserSummary>> {
    let params = new HttpParams().set('skip', skip).set('take', take);
    if (search.trim()) params = params.set('search', search.trim());
    if (active !== null) params = params.set('active', active);
    return this.http.get<Page<UserSummary>>(`${this.base}/users`, { params });
  }

  createUser(
    form: UserForm,
    roleCodes: string[],
    scopes: Scope[],
  ): Observable<{ user: UserSummary; passwordLinkSent: boolean }> {
    return this.http.post<{ user: UserSummary; passwordLinkSent: boolean }>(`${this.base}/users`, {
      ...form,
      roleCodes,
      scopes,
    });
  }

  updateUser(id: string, form: UserForm): Observable<UserSummary> {
    return this.http.put<UserSummary>(`${this.base}/users/${id}`, form);
  }

  setUserRoles(id: string, codes: string[]): Observable<UserSummary> {
    return this.http.put<UserSummary>(`${this.base}/users/${id}/roles`, { codes });
  }

  setUserScopes(id: string, scopes: Scope[]): Observable<UserSummary> {
    return this.http.put<UserSummary>(`${this.base}/users/${id}/scopes`, { scopes });
  }

  setUserActive(id: string, enabled: boolean): Observable<UserSummary> {
    return this.http.put<UserSummary>(`${this.base}/users/${id}/active`, { enabled });
  }

  sendPasswordLink(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/users/${id}/password-link`, {});
  }

  listHierarchy(): Observable<HierarchyMember[]> {
    return this.http.get<HierarchyMember[]>(`${this.base}/hierarchy`);
  }

  setManager(id: string, managerId: string | null): Observable<HierarchyMember> {
    return this.http.put<HierarchyMember>(`${this.base}/hierarchy/${id}/manager`, { managerId });
  }

  listRoles(): Observable<RoleInfo[]> {
    return this.http.get<RoleInfo[]>(`${this.base}/roles`);
  }

  listPermissions(): Observable<PermissionInfo[]> {
    return this.http.get<PermissionInfo[]>(`${this.base}/permissions`);
  }

  setRolePermissions(roleId: string, codes: string[]): Observable<RoleInfo> {
    return this.http.put<RoleInfo>(`${this.base}/roles/${roleId}/permissions`, { codes });
  }

  listModules(): Observable<ModuleInfo[]> {
    return this.http.get<ModuleInfo[]>(`${this.base}/modules`);
  }

  setModuleEnabled(code: string, enabled: boolean): Observable<void> {
    return this.http.put<void>(`${this.base}/modules/${encodeURIComponent(code)}`, { enabled });
  }

  audit(f: AuditFilter): Observable<Page<AuditEntry>> {
    let params = new HttpParams().set('skip', f.skip ?? 0).set('take', f.take ?? 20);
    if (f.entityType) params = params.set('entityType', f.entityType);
    if (f.action?.trim()) params = params.set('action', f.action.trim());
    if (f.from) params = params.set('from', new Date(`${f.from}T00:00:00`).toISOString());
    // "to" is exclusive on the server, so the chosen day is included by moving to the next midnight
    if (f.to) params = params.set('to', new Date(new Date(`${f.to}T00:00:00`).getTime() + 86_400_000).toISOString());
    return this.http.get<Page<AuditEntry>>(`${this.base}/audit`, { params });
  }

  listPricingRules(): Observable<PricingRule[]> {
    return this.http.get<PricingRule[]>(`${this.base}/pricing-rules`);
  }

  setPricingRule(key: string, value: number): Observable<PricingRule> {
    return this.http.put<PricingRule>(`${this.base}/pricing-rules/${encodeURIComponent(key)}`, { value });
  }

  listMaster(list: MasterList, includeInactive = true): Observable<MasterItem[]> {
    const params = new HttpParams().set('includeInactive', includeInactive);
    return this.http.get<MasterItem[]>(`${this.root}/master/${list}`, { params });
  }

  createMaster(list: MasterList, input: MasterInput): Observable<MasterItem> {
    return this.http.post<MasterItem>(`${this.base}/master/${list}`, input);
  }

  updateMaster(list: MasterList, id: string, input: MasterInput): Observable<MasterItem> {
    return this.http.put<MasterItem>(`${this.base}/master/${list}/${id}`, input);
  }

  deleteMaster(list: MasterList, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/master/${list}/${id}`);
  }
}

export interface PricingRule {
  key: string;
  value: number;
  unit: string;
  description: string;
  updatedAt: string;
}

export type MasterList = 'areas' | 'specialties' | 'classes' | 'expense-types' | 'product-lines';

export interface MasterItem {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  active: boolean;
  parentId: string | null;
  kind: string | null;
  sortOrder: number | null;
}

export interface MasterInput {
  code: string;
  nameEn: string;
  nameAr: string;
  active: boolean;
  parentId?: string | null;
  kind?: string | null;
  sortOrder?: number | null;
}
