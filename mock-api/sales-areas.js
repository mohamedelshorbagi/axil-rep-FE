// Mock of the backend's /sales endpoints (areas and pharmacy assignment). Clearly fake data.
// The people to assign are the mock users with the tele_sales or sales_rep role (see /admin/users).
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createSalesAreas({ HttpError, need, page }) {
  const areas = [
    { id: 'sa1', code: 'SA-NORTH', nameEn: 'Mock North territory', nameAr: 'قطاع الشمال التجريبي', active: true },
    { id: 'sa2', code: 'SA-SOUTH', nameEn: 'Mock South territory', nameAr: 'قطاع الجنوب التجريبي', active: true },
  ];
  const names = { 'u-ts1': 'Mock Tele Sales', 'u-sr1': 'Mock Sales Rep 1' };
  const pharmacies = Array.from({ length: 24 }, (_, i) => ({ id: `sap-${i + 1}`, systemCode: `PH-${String(i + 1).padStart(4, '0')}`, name: `Mock Pharmacy ${i + 1}`,
    salesAreaId: i % 5 === 4 ? null : i % 2 ? 'sa2' : 'sa1', teleSalesId: i % 5 === 4 ? null : 'u-ts1', salesRepId: i % 4 === 3 ? null : 'u-sr1' }));
  const row = (p) => ({ ...p, areaId: null, teleSalesName: names[p.teleSalesId] ?? null, salesRepName: names[p.salesRepId] ?? null });
  const view = (a) => ({ ...a, pharmacyCount: pharmacies.filter((p) => p.salesAreaId === a.id).length });

  return function handle(method, path, q, body, c) {
    if (!path.startsWith('/sales/areas') && !path.startsWith('/sales/pharmacies')) return undefined;
    need(c, 'sales_areas.manage');
    const [, , what, id, change] = path.split('/');
    if (what === 'pharmacies') {
      if (method === 'PUT') {
        const p = pharmacies.find((x) => x.id === id);
        const field = { 'sales-area': 'salesAreaId', tele_sales: 'teleSalesId', sales_rep: 'salesRepId' }[change];
        if (!p || !field) throw new HttpError(404, 'Not found');
        p[field] = field === 'salesAreaId' ? body.salesAreaId : body.userId;
        return true;
      }
      const s = (q.get('search') || '').toLowerCase();
      return page(pharmacies.filter((p) => (!s || `${p.name} ${p.systemCode}`.toLowerCase().includes(s)) && (!q.get('salesAreaId') || p.salesAreaId === q.get('salesAreaId'))
        && (q.get('unassigned') !== 'true' || !p.salesAreaId || !p.teleSalesId || !p.salesRepId)).map(row), q);
    }
    if (method === 'GET' && !id) return areas.map(view);
    if (areas.some((a) => a.code === body.code && a.id !== id)) throw new HttpError(409, 'Code already used');
    if (method === 'POST' && !id) { const a = { ...body, id: randomUUID() }; areas.push(a); return view(a); }
    const a = areas.find((x) => x.id === id);
    if (!a) throw new HttpError(404, 'Not found');
    Object.assign(a, body);
    return view(a);
  };
};
