import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export interface StoredFile { id: string; originalName: string; contentType: string; sizeBytes: number }

/** The backend's /files: the server decides which types and sizes it accepts and who may read a file. */
@Injectable({ providedIn: 'root' })
export class FilesApi {
  private readonly http = inject(HttpClient);
  private readonly root = `${inject(AppConfigService).value.apiBaseUrl}/files`;

  upload(kind: string, file: File): Observable<StoredFile> {
    const body = new FormData();
    body.set('kind', kind);
    body.set('file', file, file.name);
    return this.http.post<StoredFile>(this.root, body);
  }

  content(id: string): Observable<Blob> {
    return this.http.get(`${this.root}/${id}/content`, { responseType: 'blob' });
  }
}

/** Hands a downloaded file to the browser as a download; it is never opened as a page of this site. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
