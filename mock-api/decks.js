// Mock of the backend's /decks and /files upload. Clearly fake data; file bytes are not kept: a preview shows a placeholder.
// The usage figures are invented, to show the report.
'use strict';
const { randomUUID } = require('crypto');

// A one-page PDF and a 1x1 PNG, so preview and download have something real to open.
function placeholderPdf() {
  const text = 'BT /F1 18 Tf 40 100 Td (Mock presentation: placeholder page) Tj ET';
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 220]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const offset = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return offset; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  return Buffer.from(`${out}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

module.exports = function createDecks({ HttpError, need }) {
  const now = () => new Date().toISOString();
  const decks = [{ id: 'deck-1', title: 'Mock deck: Line A', lineId: 'l1', active: true, createdAt: now() }];
  const versions = [{ id: 'ver-1', deckId: 'deck-1', versionNo: 1, kind: 'pdf', fileId: 'file-deck-1', slideCount: 12, status: 'published', publishedAt: now(), note: 'First mock version', createdAt: now() }];
  decks.push({ id: 'deck-2', title: 'Mock deck: new product', lineId: null, active: true, createdAt: now() });
  versions.push({ id: 'ver-2', deckId: 'deck-2', versionNo: 1, kind: 'pptx', fileId: 'file-deck-2', slideCount: 9, status: 'draft', publishedAt: null, note: null, createdAt: now() });
  decks.push({ id: 'deck-3', title: 'Mock deck: product launch', lineId: null, active: true, createdAt: now() });
  versions.push({ id: 'ver-3', deckId: 'deck-3', versionNo: 1, kind: 'pdf', fileId: 'file-deck-3', slideCount: 4, status: 'published', publishedAt: now(), note: null, createdAt: now() });
  // slide times by visit; the seeded visits of the mock rep each showed the four-slide deck
  const usage = Object.entries({ 'v-2': [38, 22, 71, 18], 'v-4': [25, 41, 33, 12] })
    .flatMap(([visitId, seconds]) => seconds.map((s, i) => ({ visitId, deckVersionId: 'ver-3', slideNo: i + 1, seconds: s })));
  const presentationsOf = (visitId) => {
    const mine = usage.filter((u) => u.visitId === visitId);
    return [...new Set(mine.map((u) => u.deckVersionId))].flatMap((id) => {
      const v = versions.find((x) => x.id === id);
      return v ? [{ deckId: v.deckId, title: decks.find((d) => d.id === v.deckId).title, versionNo: v.versionNo, slideCount: v.slideCount,
        slides: mine.filter((u) => u.deckVersionId === id).map((u) => ({ slideNo: u.slideNo, seconds: u.seconds })) }] : [];
    });
  };
  const view = (d) => {
    const mine = versions.filter((v) => v.deckId === d.id);
    const max = (s) => mine.filter((v) => v.status === s).reduce((m, v) => Math.max(m, v.versionNo), 0) || null;
    return { ...d, latestPublished: max('published'), draftVersion: max('draft') };
  };
  const deckOr404 = (id) => { const d = decks.find((x) => x.id === id); if (!d) throw new HttpError(404, 'Deck not found.'); return d; };

  function handle(method, path, q, body, c) {
    let m;
    const content = /^\/files\/([^/]+)\/content$/.exec(path);
    const held = content && versions.find((v) => v.fileId === content[1]);
    if (held) { need(c); return held.kind === 'image' ? { __raw: PNG, type: 'image/png' } : { __raw: placeholderPdf(), type: 'application/pdf' }; }
    if (path === '/files' && method === 'POST') { need(c); return { id: randomUUID(), originalName: 'mock', contentType: 'application/pdf', sizeBytes: 1 }; }
    if (path !== '/decks' && !path.startsWith('/decks/')) return undefined;
    // what any signed-in rep reads and sends
    if (path === '/decks/manifest') {
      need(c);
      return decks.filter((d) => d.active).flatMap((d) => {
        const v = versions.filter((x) => x.deckId === d.id && x.status === 'published').sort((a, b) => b.versionNo - a.versionNo)[0];
        return v ? [{ deckId: d.id, title: d.title, lineId: d.lineId, versionId: v.id, versionNo: v.versionNo, kind: v.kind, fileId: v.fileId, fileSizeBytes: 1, contentType: 'application/pdf', slideCount: v.slideCount, publishedAt: v.publishedAt }] : [];
      });
    }
    if (path === '/decks/usage') { need(c); usage.push(...body.events); return { accepted: body.events.length, duplicates: 0, rejected: 0, items: [] }; }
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
    if ((m = /^\/decks\/([^/]+)\/usage$/.exec(path))) {
      const d = deckOr404(m[1]);
      const shown = versions.filter((v) => v.deckId === d.id && v.status === 'published');
      const count = Math.min(shown[0]?.slideCount ?? 0, 6);
      const seconds = [38, 22, 71, 18, 30, 12];
      return { deckId: d.id, versionNo: Number(q.get('version')) || null,
        slides: Array.from({ length: count }, (_, i) => ({ slideNo: i + 1, views: 6 - i % 3, totalSeconds: seconds[i] * (6 - i % 3), averageSeconds: seconds[i] })) };
    }
    if ((m = /^\/decks\/([^/]+)$/.exec(path))) {
      const d = deckOr404(m[1]);
      if (method === 'PUT') { if (body.title) d.title = body.title; if (typeof body.active === 'boolean') d.active = body.active; return view(d); }
      return { deck: view(d), versions: versions.filter((v) => v.deckId === d.id).sort((a, b) => b.versionNo - a.versionNo) };
    }
    return undefined;
  }
  handle.presentationsOf = presentationsOf;
  return handle;
};
