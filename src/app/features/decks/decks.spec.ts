import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { Deck, DeckVersion } from '../../core/decks/decks.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { Decks } from './decks';

const deck: Deck = { id: 'd1', title: 'Mock deck', lineId: null, active: true, createdAt: '2026-12-01T00:00:00Z', latestPublished: 1, draftVersion: 2 };
const version = (versionNo: number, status: string): DeckVersion => ({
  id: `v${versionNo}`, versionNo, kind: 'pdf', fileId: `f${versionNo}`, slideCount: 4, status, publishedAt: null, note: null, createdAt: '2026-12-01T00:00:00Z',
});

function open() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
      { provide: AuthService, useValue: { hasPermission: () => false } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(Decks);
  f.detectChanges();
  http.expectOne('/api/decks').flush([deck]);
  f.detectChanges();
  const el = (id: string) => f.nativeElement.querySelector(`[data-testid="${id}"]`);
  el('open').click();
  http.expectOne('/api/decks/d1').flush({ deck, versions: [version(2, 'draft'), version(1, 'published')] });
  f.detectChanges();
  return { http, f, el };
}

const choose = (c: Decks, type: string) => c.pick({ target: { files: [new File(['x'], 'mock.bin', { type })] } } as unknown as Event);

describe('Decks', () => {
  it('offers publish and delete for drafts only', () => {
    const { f } = open();
    expect(f.nativeElement.querySelectorAll('[data-testid="version"]').length).toBe(2);
    expect(f.nativeElement.querySelectorAll('[data-testid="publish"]').length).toBe(1);
    expect(f.nativeElement.querySelectorAll('[data-testid="delete"]').length).toBe(1);
  });

  it('uploads the file first and then adds it as a version', () => {
    const { http, f } = open();
    choose(f.componentInstance, 'application/pdf');
    f.componentInstance.slides = 7;
    f.componentInstance.upload();
    const up = http.expectOne('/api/files');
    expect((up.request.body as FormData).get('kind')).toBe('deck_version');
    up.flush({ id: 'new-file' });
    const add = http.expectOne('/api/decks/d1/versions');
    expect(add.request.body).toEqual({ kind: 'pdf', fileId: 'new-file', slideCount: 7, note: null });
    add.flush(version(3, 'draft'));
    http.expectOne('/api/decks').flush([deck]);
    http.expectOne('/api/decks/d1').flush({ deck, versions: [] });
  });

  it('refuses a file type the server would reject', () => {
    const { http, f, el } = open();
    choose(f.componentInstance, 'video/mp4');
    f.componentInstance.upload();
    f.detectChanges();
    http.expectNone('/api/files');
    expect(el('error').textContent).toContain('decks.err.type');
  });

  it('publishes only after confirmation and shows a refusal', () => {
    const { http, f, el } = open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    el('publish').click();
    http.expectNone('/api/decks/versions/v2/publish');
    el('publish').click();
    http.expectOne('/api/decks/versions/v2/publish').flush({}, { status: 409, statusText: 'Conflict' });
    http.expectOne('/api/decks').flush([deck]);
    http.expectOne('/api/decks/d1').flush({ deck, versions: [] });
    f.detectChanges();
    expect(el('error').textContent).toContain('decks.err.conflict');
    confirm.mockRestore();
  });

  it('creates a deck without a product line when the user cannot list lines', () => {
    const { http, f, el } = open();
    expect(el('new-line')).toBeNull();
    f.componentInstance.title = '  New deck ';
    f.componentInstance.create();
    const post = http.expectOne((r) => r.method === 'POST' && r.url === '/api/decks');
    expect(post.request.body).toEqual({ title: 'New deck', lineId: null });
  });
});
