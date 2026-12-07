// Mock of the backend's /deliveries read endpoints (supervisor check-in report). Clearly fake data.
'use strict';

module.exports = function createCheckIns({ HttpError, need, page }) {
  const reps = [{ id: 'u-sr1', name: 'Mock Sales Rep 1' }, { id: 'u-sr2', name: 'Mock Sales Rep 2' }];
  const ZONE_METERS = 50;
  // null = assigned but not checked in yet
  const rows = [12, 35, 180, 8, 64, 20, null, 410].map((distanceM, i) => {
    const rep = reps[i % 2];
    const at = new Date(Date.now() - i * 5 * 3600e3).toISOString();
    const far = distanceM !== null && distanceM > ZONE_METERS;
    const checkIns = distanceM === null ? [] : [{ id: `ci-${i}`, distanceM, withinZone: !far, reason: far ? 'Mock: delivered at the back entrance' : null, mockLocation: i === 3, createdAt: at }];
    return { id: `d-${i}`, orderNo: 1001 + i, pharmacyName: `Mock Pharmacy ${i + 1}`, assignedTo: rep.id, repName: rep.name, status: checkIns.length ? 'checked_in' : 'assigned',
      assignedAt: at, checkInCount: checkIns.length, flagged: checkIns.some((c) => !c.withinZone || c.mockLocation), checkIns };
  });
  const view = ({ checkIns, ...d }) => d;

  return function handle(method, path, q, body, c) {
    if (path !== '/deliveries' && !path.startsWith('/deliveries/')) return undefined;
    need(c, 'deliveries.view');
    const id = path.split('/')[2];
    if (id) {
      const d = rows.find((r) => r.id === id);
      if (!d) throw new HttpError(404, 'Delivery not found.');
      return { delivery: view(d), checkIns: d.checkIns, photos: [] };
    }
    const day = (r) => r.assignedAt.slice(0, 10);
    return page(rows.filter((r) => (!q.get('repId') || r.assignedTo === q.get('repId')) && (!q.get('from') || day(r) >= q.get('from')) && (!q.get('to') || day(r) <= q.get('to'))
      && (q.get('flagged') !== 'true' || r.flagged)).map(view), q);
  };
};
