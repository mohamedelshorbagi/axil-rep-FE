// Mock of the backend's /pharmacy-stock endpoints. Counts are kept as history. Clearly fake data.
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createPharmacyStock({ HttpError, need, products }) {
  const counts = []; // newest last
  const product = (id) => products.find((p) => p.id === id);

  return function handle(method, path, q, body, c) {
    if (path !== '/pharmacy-stock' && !path.startsWith('/pharmacy-stock/')) return undefined;
    if (method === 'POST') {
      need(c, 'pharmacy_stock.record');
      let saved = 0;
      for (const i of body.items) {
        if (!product(i.productId)) throw new HttpError(404, 'Product not found');
        if (counts.some((x) => x.clientRecordId === i.clientRecordId)) continue;
        counts.push({ ...i, id: randomUUID(), pharmacyId: body.pharmacyId, visitId: body.visitId, recordedBy: c.id, recordedAt: new Date().toISOString() });
        saved++;
      }
      return { saved, duplicates: body.items.length - saved };
    }
    need(c, 'pharmacy_stock.view');
    const [, , pharmacyId, , productId] = path.split('/');
    const mine = counts.filter((x) => x.pharmacyId === pharmacyId).reverse();
    if (productId) return mine.filter((x) => x.productId === productId).map(({ id, quantity, visitId, recordedBy, recordedAt }) => ({ id, quantity, visitId, recordedBy, recordedAt }));
    return mine.filter((x, i) => mine.findIndex((y) => y.productId === x.productId) === i).map((x) => {
      const p = product(x.productId);
      return { productId: x.productId, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, quantity: x.quantity, recordedAt: x.recordedAt, visitId: x.visitId };
    });
  };
};
