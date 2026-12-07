// Mock of the backend's /visits read endpoints and /files/{id}/content. Clearly fake data.
'use strict';

module.exports = function createVisits({ HttpError, need, page }) {
  const reps = [{ id: 'u-mr1', name: 'Mock Medical Rep 1' }, { id: 'u-mr2', name: 'Mock Medical Rep 2' }];
  const ZONE_METERS = 200;
  const rows = [30, 120, 650, 15, 240, 90].map((distanceM, i) => {
    const rep = reps[i % 2];
    const at = new Date(Date.now() - i * 7 * 3600e3).toISOString();
    const far = distanceM > ZONE_METERS;
    return {
      id: `v-${i}`, repId: rep.id, repName: rep.name, doctorId: `doc-${i}`, doctorName: `Mock Doctor ${i + 1}`, pharmacyId: null, pharmacyName: null, areaId: null, planItemId: null,
      status: i === 0 ? 'checked_in' : 'completed', latitude: 30.04 + i / 100, longitude: 31.23 + i / 100, accuracyM: 8, distanceM, withinZone: !far,
      reason: far ? 'Mock: the clinic moved' : null, mockLocation: i === 3, deviceTime: at, createdAt: at, completedAt: i === 0 ? null : at, signatureFileId: i === 1 ? 'file-sig' : null,
    };
  });
  const detail = (v) => ({
    visit: v,
    report: v.status === 'completed' ? { visitId: v.id, notes: 'Mock call report.', nextAction: 'Mock follow-up', nextVisitDate: v.createdAt.slice(0, 10) } : null,
    samples: v.status === 'completed' ? [{ id: `${v.id}-s`, productId: 'p1', code: 'MOCK-001', nameEn: 'Mock Product 1', nameAr: 'منتج تجريبي 1', units: 2 }] : [],
    voiceNotes: v.id === 'v-1' ? [{ id: 'vn-1', visitId: v.id, fileId: 'file-voice', durationS: 12, transcript: null, createdAt: v.createdAt }] : [],
  });

  return function handle(method, path, q, body, c) {
    if (/^\/files\/[^/]+\/content$/.test(path)) { need(c); return { mock: 'file content' }; }
    if (method !== 'GET' || (path !== '/visits' && !path.startsWith('/visits/'))) return undefined;
    need(c);
    const manage = c.perms.includes('field.manage');
    if (!manage && !c.perms.includes('field.rep')) throw new HttpError(403, 'Forbidden');
    const mine = rows.filter((v) => manage || v.repId === c.id);
    const id = path.split('/')[2];
    if (id) {
      const v = mine.find((r) => r.id === id);
      if (!v) throw new HttpError(404, 'Visit not found.');
      return detail(v);
    }
    const day = (v) => v.createdAt.slice(0, 10);
    return page(mine.filter((v) => (!q.get('status') || v.status === q.get('status')) && (!manage || !q.get('repId') || v.repId === q.get('repId'))
      && (!q.get('from') || day(v) >= q.get('from')) && (!q.get('to') || day(v) <= q.get('to')) && (q.get('flagged') !== 'true' || !v.withinZone || v.mockLocation)), q);
  };
};
