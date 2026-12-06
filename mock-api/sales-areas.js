// Mock routes for sales areas and pharmacy assignment. The backend has no such API yet. Clearly fake data.
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createSalesAreas({ HttpError, need, page }) {
  const areas = [
    { id: 'sa1', code: 'SA-NORTH', nameEn: 'Mock North territory', nameAr: 'قطاع الشمال التجريبي', active: true },
    { id: 'sa2', code: 'SA-SOUTH', nameEn: 'Mock South territory', nameAr: 'قطاع الجنوب التجريبي', active: true },
  ];
  const staff = {
    teleSales: [{ id: 'ts1', fullName: 'Mock Tele Sales 1' }, { id: 'ts2', fullName: 'Mock Tele Sales 2' }],
    salesReps: [{ id: 'sr1', fullName: 'Mock Sales Rep 1' }, { id: 'sr2', fullName: 'Mock Sales Rep 2' }],
  };
  const pharmacies = Array.from({ length: 24 }, (_, i) => ({ pharmacyId: `sap-${i + 1}`, systemCode: `PH-${String(i + 1).padStart(4, '0')}`, name: `Mock Pharmacy ${i + 1}`,
    salesAreaId: i % 5 === 4 ? null : i % 2 ? 'sa2' : 'sa1', teleSalesId: i % 5 === 4 ? null : 'ts1', salesRepId: i % 4 === 3 ? null : 'sr1' }));
  const named = (list, id) => list.find((x) => x.id === id)?.fullName ?? null;
  const row = (p) => ({ ...p, teleSalesName: named(staff.teleSales, p.teleSalesId), salesRepName: named(staff.salesReps, p.salesRepId) });
  const view = (a) => ({ ...a, pharmacyCount: pharmacies.filter((p) => p.salesAreaId === a.id).length });

  return function handle(method, path, q, body, c) {
    if (path !== '/sales-areas' && !path.startsWith('/sales-areas/')) return undefined;
    need(c, 'sales_areas.manage');
    if (path === '/sales-areas/staff') return staff;
    if (path === '/sales-areas/pharmacies') {
      if (method === 'PUT') {
        const targets = pharmacies.filter((p) => body.pharmacyIds.includes(p.pharmacyId));
        for (const p of targets) for (const k of ['salesAreaId', 'teleSalesId', 'salesRepId']) if (body[k]) p[k] = body[k];
        return { updated: targets.length };
      }
      const s = (q.get('search') || '').toLowerCase();
      return page(pharmacies.filter((p) => (!s || `${p.name} ${p.systemCode}`.toLowerCase().includes(s)) && (!q.get('salesAreaId') || p.salesAreaId === q.get('salesAreaId'))
        && (q.get('unassigned') !== 'true' || !p.salesAreaId || !p.teleSalesId || !p.salesRepId)).map(row), q);
    }
    const id = path.split('/')[2];
    if (method === 'GET' && !id) return areas.map(view);
    if (areas.some((a) => a.code === body.code && a.id !== id)) throw new HttpError(409, 'Code already used');
    if (method === 'POST' && !id) { const a = { ...body, id: randomUUID() }; areas.push(a); return view(a); }
    const a = areas.find((x) => x.id === id);
    if (!a) throw new HttpError(404, 'Not found');
    Object.assign(a, body);
    return view(a);
  };
};
