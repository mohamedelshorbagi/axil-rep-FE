import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { AppConfigService } from '../../../core/config/app-config.service';
import { Deck, DeckVersion } from '../../../core/decks/decks.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { DeckDetailView } from '../deck-detail/deck-detail';
import { Decks } from './decks';

const deck: Deck = { id: 'd1', title: 'Mock deck', lineId: null, active: true, createdAt: '2026-12-01T00:00:00Z', latestPublished: 1, draftVersion: 2 };
const other: Deck = { ...deck, id: 'd2', title: 'Old deck', active: false, draftVersion: null };
const version = (versionNo: number, status: string): DeckVersion => ({
  id: `v${versionNo}`, versionNo, kind: 'pdf', fileId: `f${versionNo}`, slideCount: 4, status, publishedAt: null, note: null, createdAt: '2026-12-01T00:00:00Z',
});
const both = [version(2, 'draft'), version(1, 'published')];
const file = (type: string) => ({ target: { files: [new File(['x'], 'Winter launch.pdf', { type })] } }) as unknown as Event;

function configure() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { value: { apiBaseUrl: '/api' } } },
      { provide: I18nService, useValue: { lang: () => 'en', t: (k: string) => k } },
      { provide: AuthService, useValue: { hasPermission: () => false } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('Presentations page', () => {
  function open() {
    const http = configure();
    const f = TestBed.createComponent(Decks);
    f.detectChanges();
    const flushList = () => {
      http.expectOne('/api/decks').flush([deck, other]);
      http.expectOne('/api/decks/d1').flush({ deck, versions: both });
      http.expectOne('/api/decks/d2').flush({ deck: other, versions: [version(1, 'published')] });
      f.detectChanges();
    };
    flushList();
    const all = (id: string): HTMLElement[] => [...f.nativeElement.querySelectorAll(`[data-testid="${id}"]`)];
    const press = (id: string) => { (all(id)[0].querySelector('button') ?? all(id)[0]).click(); f.detectChanges(); };
    return { http, f, all, press, flushList };
  }

  it('shows a card per presentation and filters them by state', () => {
    const { all, press } = open();
    expect(all('deck').length).toBe(2);
    expect(all('card-publish').length).toBe(1);
    press('filter-inactive');
    expect(all('deck').map((d) => d.querySelector('b')!.textContent)).toEqual(['Old deck']);
    press('filter-draft');
    expect(all('deck').length).toBe(1);
  });

  it('creates the presentation, uploads the file and adds it as a draft', () => {
    const { http, f, flushList } = open();
    f.componentInstance.openUpload();
    f.componentInstance.pick(file('application/pdf'));
    expect(f.componentInstance.title).toBe('Winter launch');
    f.componentInstance.slides = 7;
    f.componentInstance.create();
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/decks').flush({ ...deck, id: 'd3' });
    const up = http.expectOne('/api/files');
    expect((up.request.body as FormData).get('kind')).toBe('deck_version');
    up.flush({ id: 'new-file' });
    const add = http.expectOne('/api/decks/d3/versions');
    expect(add.request.body).toEqual({ kind: 'pdf', fileId: 'new-file', slideCount: 7, note: null });
    add.flush(version(1, 'draft'));
    flushList();
  });

  it('does not create a second presentation when the file step is retried', () => {
    const { http, f, flushList } = open();
    f.componentInstance.openUpload();
    f.componentInstance.pick(file('application/pdf'));
    f.componentInstance.create();
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/decks').flush({ ...deck, id: 'd3' });
    http.expectOne('/api/files').flush({}, { status: 400, statusText: 'Bad Request' });
    flushList();
    f.componentInstance.create();
    http.expectNone((r) => r.method === 'POST' && r.url === '/api/decks');
    http.expectOne('/api/files').flush({ id: 'new-file' });
    http.expectOne('/api/decks/d3/versions').flush(version(1, 'draft'));
    flushList();
  });

  it('refuses a file type the server would reject', () => {
    const { http, f } = open();
    f.componentInstance.openUpload();
    f.componentInstance.pick(file('video/mp4'));
    f.componentInstance.title = 'Video';
    f.componentInstance.create();
    http.expectNone('/api/files');
    http.expectNone((r) => r.method === 'POST');
  });

  it('publishes a draft from its card only after confirmation', () => {
    const { http, press, flushList } = open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    press('card-publish');
    http.expectNone('/api/decks/versions/v2/publish');
    press('card-publish');
    http.expectOne('/api/decks/versions/v2/publish').flush(version(2, 'published'));
    flushList();
    confirm.mockRestore();
  });
});

describe('Presentation details', () => {
  const slides = [{ slideNo: 1, views: 3, totalSeconds: 60, averageSeconds: 20 }, { slideNo: 2, views: 3, totalSeconds: 120, averageSeconds: 40 }];

  function open() {
    const http = configure();
    const f = TestBed.createComponent(DeckDetailView);
    f.componentRef.setInput('deckId', 'd1');
    f.detectChanges();
    http.expectOne('/api/decks/d1').flush({ deck, versions: both });
    http.expectOne('/api/decks/d1/usage').flush({ deckId: 'd1', versionNo: null, slides });
    f.detectChanges();
    const all = (id: string): HTMLElement[] => [...f.nativeElement.querySelectorAll(`[data-testid="${id}"]`)];
    const press = (id: string) => { (all(id)[0].querySelector('button') ?? all(id)[0]).click(); f.detectChanges(); };
    return { http, f, all, press };
  }

  it('offers publish and delete for drafts only, and shows the time per slide', () => {
    const { all } = open();
    expect(all('version').length).toBe(2);
    expect(all('publish').length).toBe(1);
    expect(all('delete').length).toBe(1);
    expect(all('usage-row').length).toBe(2);
    expect(all('usage-row')[1].querySelector<HTMLElement>('i')!.style.inlineSize).toBe('100%');
  });

  it('shows a refusal and reads the presentation again', () => {
    const { http, f, all, press } = open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    press('publish');
    http.expectOne('/api/decks/versions/v2/publish').flush({}, { status: 409, statusText: 'Conflict' });
    http.expectOne('/api/decks/d1').flush({ deck, versions: [] });
    f.detectChanges();
    expect(all('detail-error')[0].textContent).toContain('decks.err.conflict');
    confirm.mockRestore();
  });

  it('previews a file with a type it sets itself', () => {
    const create = vi.fn((_: Blob) => 'blob:preview');
    URL.createObjectURL = create;
    URL.revokeObjectURL = vi.fn();
    const { http, f, all, press } = open();
    press('preview');
    http.expectOne('/api/files/f2/content').flush(new Blob(['<html>'], { type: 'text/html' }));
    f.detectChanges();
    expect(create.mock.calls[0][0].type).toBe('application/pdf');
    expect(all('viewer').length).toBe(1);
  });

  it('renames the presentation', () => {
    const { http, f } = open();
    f.componentInstance.title = '  Renamed ';
    f.componentInstance.rename();
    const put = http.expectOne((r) => r.method === 'PUT' && r.url === '/api/decks/d1');
    expect(put.request.body).toEqual({ title: 'Renamed' });
    put.flush(deck);
    http.expectOne('/api/decks/d1').flush({ deck, versions: both });
  });
});
