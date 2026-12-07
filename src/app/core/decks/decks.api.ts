import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

/**
 * The e-detailing library (backend /decks, permission decks.manage). A version starts as a draft; publishing
 * makes it the one reps present. A published version cannot be deleted, only followed by a new one.
 */
export interface Deck { id: string; title: string; lineId: string | null; active: boolean; createdAt: string; latestPublished: number | null; draftVersion: number | null }
export type DeckKind = 'pdf' | 'pptx' | 'image';
export interface DeckVersion {
  id: string;
  versionNo: number;
  kind: string;
  fileId: string;
  slideCount: number | null;
  status: 'draft' | 'published' | string;
  publishedAt: string | null;
  note: string | null;
  createdAt: string;
}
export interface DeckDetail { deck: Deck; versions: DeckVersion[] }
export interface SlideUsage { slideNo: number; views: number; totalSeconds: number; averageSeconds: number }
export interface UsageReport { deckId: string; versionNo: number | null; slides: SlideUsage[] }

/** Translation key of a file kind; an unknown kind shows as itself. */
export const kindKey = (kind: string): string => (['pdf', 'pptx', 'docx', 'image', 'video'].includes(kind) ? `decks.kind.${kind}` : kind);

export interface VersionInput { kind: DeckKind; fileId: string; slideCount: number | null; note: string | null }

/**
 * File types the backend's /files accepts for a deck today. The task also names Word and video, which the
 * backend rejects, so they are not offered.
 */
export const DECK_FILE_TYPES: Readonly<Record<string, DeckKind>> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
};

@Injectable({ providedIn: 'root' })
export class DecksApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/decks`;

  /** Time per slide as the reps' phones recorded it, for all published versions or one. */
  usage(id: string, version: number | null): Observable<UsageReport> {
    return this.http.get<UsageReport>(`${this.root}/${id}/usage`, version === null ? {} : { params: { version } });
  }
  list(): Observable<Deck[]> { return this.http.get<Deck[]>(this.root); }
  detail(id: string): Observable<DeckDetail> { return this.http.get<DeckDetail>(`${this.root}/${id}`); }
  create(title: string, lineId: string | null): Observable<Deck> { return this.http.post<Deck>(this.root, { title, lineId }); }
  update(id: string, change: { title?: string; active?: boolean }): Observable<Deck> { return this.http.put<Deck>(`${this.root}/${id}`, change); }
  addVersion(id: string, v: VersionInput): Observable<DeckVersion> { return this.http.post<DeckVersion>(`${this.root}/${id}/versions`, v); }
  publish(versionId: string): Observable<DeckVersion> { return this.http.post<DeckVersion>(`${this.root}/versions/${versionId}/publish`, {}); }
  deleteDraft(versionId: string): Observable<void> { return this.http.delete<void>(`${this.root}/versions/${versionId}`); }
}
