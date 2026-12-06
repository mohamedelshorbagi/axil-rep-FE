// Mock routes for the supervisor check-in report. The backend has no such API yet. Clearly fake data.
'use strict';

module.exports = function createCheckIns({ need, page }) {
  const reps = [{ id: 'sr1', fullName: 'Mock Sales Rep 1' }, { id: 'sr2', fullName: 'Mock Sales Rep 2' }];
  const ZONE_METERS = 50;
  const rows = [12, 35, 180, 8, 64, 20, 410, 45].map((distanceMeters, i) => {
    const rep = reps[i % 2];
    const far = distanceMeters > ZONE_METERS;
    return { id: `ci-${i}`, repId: rep.id, repName: rep.fullName, pharmacyName: `Mock Pharmacy ${i + 1}`, orderNo: 1001 + i, at: new Date(Date.now() - i * 5 * 3600e3).toISOString(),
      distanceMeters, farFromPharmacy: far, mockLocation: i === 3, reason: far ? 'Mock: delivered at the back entrance' : null };
  });

  return function handle(method, path, q, body, c) {
    if (path !== '/check-ins' && path !== '/check-ins/reps') return undefined;
    need(c, 'check_ins.view');
    if (path === '/check-ins/reps') return reps;
    const day = (r) => r.at.slice(0, 10);
    return page(rows.filter((r) => (!q.get('repId') || r.repId === q.get('repId')) && (!q.get('from') || day(r) >= q.get('from')) && (!q.get('to') || day(r) <= q.get('to'))
      && (q.get('flaggedOnly') !== 'true' || r.farFromPharmacy || r.mockLocation)), q);
  };
};
