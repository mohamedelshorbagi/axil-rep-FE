// Mock of the backend's /visits, /samples and /files/{id}/content. Clearly fake data.
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createVisits({ HttpError, need, page, products, presentationsOf }) {
  const reps = [{ id: 'u-mr1', name: 'Mock Medical Rep 1' }, { id: 'u-mr2', name: 'Mock Medical Rep 2' }];
  const ZONE_METERS = 200;
  const now = () => new Date().toISOString();
  // the same fake doctors and pharmacies the other mock files use
  const places = {};
  for (const n of [1, 2, 3, 4, 5]) places[`d${n}`] = { name: `Dr Mock ${n}`, latitude: 30 + n / 1000, longitude: 31 + n / 1000 };
  for (const [n, name] of [[1, 'One'], [2, 'Two'], [3, 'Three']]) places[`ph-${n}`] = { name: `Mock Pharmacy ${name}`, latitude: 30, longitude: 31 };
  const rows = [30, 120, 650, 15, 240, 90].map((distanceM, i) => {
    const rep = reps[i % 2];
    const at = new Date(Date.now() - i * 7 * 3600e3).toISOString();
    const far = distanceM > ZONE_METERS;
    const doctorId = i % 2 ? 'd3' : `d${(i / 2) % 2 + 1}`;
    return {
      id: `v-${i}`, repId: rep.id, repName: rep.name, doctorId, doctorName: places[doctorId].name, pharmacyId: null, pharmacyName: null, areaId: null, planItemId: null,
      status: i === 0 ? 'checked_in' : 'completed', latitude: 30.04 + i / 100, longitude: 31.23 + i / 100, accuracyM: 8, distanceM, withinZone: !far,
      reason: far ? 'Mock: the clinic moved' : null, mockLocation: i === 3, deviceTime: at, createdAt: at, completedAt: i === 0 ? null : new Date(Date.parse(at) + (9 + i) * 60e3).toISOString(), signatureFileId: i === 0 ? null : 'file-sig',
    };
  });

  const line = (visitId, productId, units) => { const p = products.find((x) => x.id === productId); return { id: `${visitId}-${productId}`, productId, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, units }; };
  const reports = {}; const samples = {}; const voice = {}; const ratings = {}; const clientIds = {};
  for (const v of rows.filter((x) => x.status === 'completed')) {
    reports[v.id] = { visitId: v.id, notes: 'Mock call report.', nextAction: 'Mock follow-up', nextVisitDate: v.createdAt.slice(0, 10) };
    samples[v.id] = [line(v.id, 'p1', 2)];
    ratings[v.id] = [{ productId: 'p1', rating: 4, comment: null }];
  }
  for (const i of [1, 2]) voice[`v-${i}`] = [{ id: `vn-${i}`, visitId: `v-${i}`, fileId: 'file-voice', durationS: 2, transcript: null, createdAt: rows[i].createdAt }];
  // two seconds of a quiet tone, so the voice note has something to play
  const wav = (() => {
    const rate = 8000, n = rate * 2, b = Buffer.alloc(44 + n, 128);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
    for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 440 * i) / rate));
    return b;
  })();
  const detail = (v) => ({ visit: v, report: reports[v.id] ?? null, samples: samples[v.id] ?? [], voiceNotes: voice[v.id] ?? [] });

  // sample bags
  const bags = { 'u-mr1': { p1: 20, p2: 12, p3: 5 } };
  const movements = [];
  const move = (rep, productId, type, units, note = null) => {
    bags[rep] ??= {};
    const held = bags[rep][productId] ?? 0;
    if (held + units < 0) throw new HttpError(409, 'Not enough samples in the bag.');
    bags[rep][productId] = held + units;
    movements.unshift({ id: movements.length + 1, repId: rep, productId, productCode: products.find((p) => p.id === productId).code, type, units, visitSampleId: null, note, createdAt: now() });
  };
  for (const [productId, units] of Object.entries(bags['u-mr1'])) { bags['u-mr1'][productId] = 0; move('u-mr1', productId, 'allocation', units); }
  const balances = (rep) => Object.entries(bags[rep] ?? {}).map(([productId, units]) => { const { id, ...p } = line('b', productId, units); return p; });

  const meters = (a, b) => {
    const rad = (d) => (d * Math.PI) / 180;
    const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
    return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
  };

  function checkIn(body, c) {
    if (clientIds[body.clientVisitId]) return clientIds[body.clientVisitId];
    const id = body.doctorId || body.pharmacyId;
    const place = places[id];
    if (!place) throw new HttpError(404, 'Doctor or pharmacy not found.');
    if (body.planItemId && rows.some((v) => v.planItemId === body.planItemId)) throw new HttpError(409, 'That planned visit already has a visit.');
    const distanceM = meters(body, place);
    const withinZone = distanceM <= ZONE_METERS;
    if (!withinZone && !body.reason) throw new HttpError(400, `You are ${distanceM} m away (the zone is ${ZONE_METERS} m). Write a reason to check in.`);
    const v = {
      id: randomUUID(), repId: c.id, repName: c.name, doctorId: body.doctorId, doctorName: body.doctorId ? place.name : null, pharmacyId: body.pharmacyId,
      pharmacyName: body.pharmacyId ? place.name : null, areaId: null, planItemId: body.planItemId, status: 'checked_in', latitude: body.latitude, longitude: body.longitude,
      accuracyM: body.accuracyM, distanceM, withinZone, reason: withinZone ? null : body.reason, mockLocation: false, deviceTime: body.deviceTime, createdAt: now(), completedAt: null, signatureFileId: null,
    };
    rows.unshift(v);
    clientIds[body.clientVisitId] = v;
    return v;
  }

  const ratingStatus = (id) => {
    const list = ratings[id] ?? [];
    const missingProductIds = (samples[id] ?? []).map((s) => s.productId).filter((p) => !list.some((r) => r.productId === p));
    return { visitId: id, ratings: list, missingProductIds, complete: missingProductIds.length === 0 };
  };

  return function handle(method, path, q, body, c) {
    let m;
    if (path === '/files/file-voice/content') { need(c); return { __raw: wav, type: 'audio/wav' }; }
    if (/^\/files\/[^/]+\/content$/.test(path)) { need(c); return { mock: 'file content' }; }
    if (path === '/samples') { need(c); return balances(c.id); }
    if (path === '/samples/movements') { need(c); return page(movements.filter((x) => x.repId === c.id), q); }
    if (path === '/samples/returns') {
      need(c, 'field.rep');
      if (!(body.units > 0)) throw new HttpError(400, 'Units must be above zero.');
      move(c.id, body.productId, 'return', -body.units, body.note);
      return balances(c.id);
    }
    if (path !== '/visits' && !path.startsWith('/visits/')) return undefined;
    need(c);
    const manage = c.perms.includes('field.manage');
    if (!manage && !c.perms.includes('field.rep')) throw new HttpError(403, 'Forbidden');
    const mine = rows.filter((v) => manage || v.repId === c.id);
    const one = (id) => { const v = mine.find((r) => r.id === id); if (!v) throw new HttpError(404, 'Visit not found.'); return v; };
    const open = (id) => { need(c, 'field.rep'); const v = one(id); if (v.status === 'completed') throw new HttpError(409, 'The visit is completed and locked.'); return v; };

    if (path === '/visits' && method === 'POST') { need(c, 'field.rep'); return checkIn(body, c); }
    if ((m = /^\/visits\/([^/]+)\/report$/.exec(path))) { const v = open(m[1]); return (reports[v.id] = { visitId: v.id, ...body }); }
    if ((m = /^\/visits\/([^/]+)\/samples$/.exec(path))) {
      const v = open(m[1]);
      for (const i of body.items) {
        move(c.id, i.productId, 'visit', -i.units);
        const list = (samples[v.id] ??= []);
        const had = list.find((s) => s.productId === i.productId);
        if (had) had.units += i.units; else list.push(line(v.id, i.productId, i.units));
      }
      return detail(v);
    }
    if ((m = /^\/visits\/([^/]+)\/voice-notes$/.exec(path))) {
      const v = open(m[1]);
      const note = { id: randomUUID(), visitId: v.id, fileId: body.fileId, durationS: body.durationS, transcript: null, createdAt: now() };
      (voice[v.id] ??= []).push(note);
      return note;
    }
    if ((m = /^\/visits\/([^/]+)\/presentations$/.exec(path))) return presentationsOf(one(m[1]).id);
    if ((m = /^\/visits\/([^/]+)\/ratings$/.exec(path))) {
      if (method === 'GET') return ratingStatus(one(m[1]).id);
      const v = open(m[1]);
      const kept = (ratings[v.id] ?? []).filter((r) => !body.items.some((i) => i.productId === r.productId));
      ratings[v.id] = [...kept, ...body.items];
      return ratingStatus(v.id);
    }
    if ((m = /^\/visits\/([^/]+)\/complete$/.exec(path))) {
      const v = open(m[1]);
      if ((samples[v.id] ?? []).length && !body.signatureFileId) throw new HttpError(400, "Samples were handed over: the receiver's signature is required.");
      if (!ratingStatus(v.id).complete) throw new HttpError(400, 'Rate every presented product first.');
      Object.assign(v, { status: 'completed', completedAt: now(), signatureFileId: body.signatureFileId });
      return detail(v);
    }
    if (method !== 'GET') return undefined;
    const id = path.split('/')[2];
    if (id) return detail(one(id));
    const day = (v) => v.createdAt.slice(0, 10);
    return page(mine.filter((v) => (!q.get('status') || v.status === q.get('status')) && (!manage || !q.get('repId') || v.repId === q.get('repId'))
      && (!q.get('doctorId') || v.doctorId === q.get('doctorId'))
      && (!q.get('from') || day(v) >= q.get('from')) && (!q.get('to') || day(v) <= q.get('to')) && (q.get('flagged') !== 'true' || !v.withinZone || v.mockLocation)), q);
  };
};
