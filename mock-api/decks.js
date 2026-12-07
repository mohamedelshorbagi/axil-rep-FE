// Mock of the backend's /decks and /files upload. Clearly fake data; file bytes are not kept.
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createDecks({ HttpError, need }) {
  const now = () => new Date().toISOString();
  const decks = [{ id: 'deck-1', title: 'Mock deck: Line A', lineId: 'l1', active: true, createdAt: now() }];
  const versions = [{ id: 'ver-1', deckId: 'deck-1', versionNo: 1, kind: 'pdf', fileId: 'file-deck-1', slideCount: 12, status: 'published', publishedAt: now(), note: 'First mock version', createdAt: now() }];
  const view = (d) => {
    const mine = versions.filter((v) => v.deckId === d.id);
    const max = (s) => mine.filter((v) => v.status === s).reduce((m, v) => Math.max(m, v.versionNo), 0) || null;
    return { ...d, latestPublished: max('published'), draftVersion: max('draft') };
  };
  const deckOr404 = (id) => { const d = decks.find((x) => x.id === id); if (!d) throw new HttpError(404, 'Deck not found.'); return d; };

  return function handle(method, path, q, body, c) {
    let m;
    if (path === '/files' && method === 'POST') { need(c); return { id: randomUUID(), originalName: 'mock', contentType: 'application/pdf', sizeBytes: 1 }; }
    if (path !== '/decks' && !path.startsWith('/decks/')) return undefined;
    need(c, 'decks.manage');
    if (path === '/decks') {
      if (method === 'GET') return decks.map(view);
      if (!String(body.title || '').trim()) throw new HttpError(400, 'A title is required.');
      const d = { id: randomUUID(), title: body.title.trim(), lineId: body.lineId || null, active: true, createdAt: now() };
      decks.push(d); return view(d);
    }
    if ((m = /^\/decks\/versions\/([^/]+)(\/publish)?$/.exec(path))) {
      const i = versions.findIndex((v) => v.id === m[1]);
      if (i < 0) throw new HttpError(404, 'Version not found.');
      if (versions[i].status !== 'draft') throw new HttpError(409, 'That version is already published.');
      if (method === 'DELETE') { versions.splice(i, 1); return null; }
      Object.assign(versions[i], { status: 'published', publishedAt: now() }); return versions[i];
    }
    if ((m = /^\/decks\/([^/]+)\/versions$/.exec(path))) {
      const d = deckOr404(m[1]);
      const v = { id: randomUUID(), deckId: d.id, versionNo: versions.filter((x) => x.deckId === d.id).reduce((n, x) => Math.max(n, x.versionNo), 0) + 1,
        kind: body.kind, fileId: body.fileId, slideCount: body.slideCount ?? null, status: 'draft', publishedAt: null, note: body.note ?? null, createdAt: now() };
      versions.push(v); return v;
    }
    if ((m = /^\/decks\/([^/]+)$/.exec(path))) {
      const d = deckOr404(m[1]);
      if (method === 'PUT') { if (body.title) d.title = body.title; if (typeof body.active === 'boolean') d.active = body.active; return view(d); }
      return { deck: view(d), versions: versions.filter((v) => v.deckId === d.id).sort((a, b) => b.versionNo - a.versionNo) };
    }
    return undefined;
  };
};
