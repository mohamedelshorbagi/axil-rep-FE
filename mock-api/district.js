// Mock of the district manager endpoints: dashboard, joint visits, sample allocation, sample requests, samples report, linked pharmacies.
// The backend does not have these yet, so the shapes here are the ones the front end asks for. Clearly fake data.
'use strict';

module.exports = function createDistrict({ HttpError, need, page }) {
  const reps = [{ id: 'u-mr1', name: 'Mock Medical Rep 1' }, { id: 'u-mr2', name: 'Mock Medical Rep 2' }, { id: 'u-mr3', name: 'Mock Medical Rep 3' }];
  const prods = [['p1', 'MOCK-001', 'Mock Product 1'], ['p2', 'MOCK-002', 'Mock Product 2'], ['p3', 'MOCK-003', 'Mock Product 3']].map(([id, code, name]) => ({ id, code, name }));
  const month = () => new Date().toISOString().slice(0, 7);

  const dashboard = (m) => {
    const rows = reps.map((r, i) => {
      const planned = 40 + i * 2, done = planned - 3 - i * 4;
      return { repId: r.id, repName: r.name, planned, done, doctors: 30 + i * 3, covered: 24 + i * 2, offSchedule: i, samples: 210 - i * 40, lastSync: new Date(Date.now() - (i === 2 ? 52 : 3) * 3600e3).toISOString() };
    });
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    return {
      month: m, repCount: rows.length, doctorCount: sum('doctors'),
      adherence: { done: sum('done'), planned: sum('planned'), previousPct: 80 },
      coverage: { covered: sum('covered'), total: sum('doctors'), previousPct: 77 },
      offSchedule: { count: sum('offSchedule'), previous: 5 },
      samplesGiven: { units: sum('samples'), products: prods.length, pendingRequests: requests.filter((r) => r.status === 'pending').length },
      visitsPerDay: Array.from({ length: 10 }, (_, i) => ({ day: `${m}-${String(i + 1).padStart(2, '0')}`, planned: 8, done: 5 + (i % 4) })),
      coverageByClass: [{ classCode: 'A', covered: 22, total: 24 }, { classCode: 'B', covered: 31, total: 40 }, { classCode: 'C', covered: 12, total: 29 }],
      sales: { elapsedDays: Math.min(92, ((Number(m.slice(5, 7)) - 1) % 3) * 30 + 25), periodDays: 92, lines: [{ name: 'Mock Line A', actual: 4_200_000, target: 6_500_000 }, { name: 'Mock Line B', actual: 3_100_000, target: 4_000_000 }] },
      trends: { adherence: [0.78, 0.8, 0.82, 0.83], coverage: [0.74, 0.77, 0.78, 0.79], offSchedule: [8, 6, 5, 3], samples: [140, 160, 150, 170], sales: [2.1, 3.9, 5.6, 7.3] },
      weekPlans: {
        week: 50, dueDate: '2026-12-03',
        rows: [
          { repId: reps[1].id, repName: reps[1].name, status: 'waiting', visits: 38 },
          { repId: reps[0].id, repName: reps[0].name, status: 'approved', visits: 40 },
          { repId: reps[2].id, repName: reps[2].name, status: 'not_sent', visits: null },
        ],
      },
      waiting: [
        { kind: 'plan', repName: reps[1].name, text: 'Week 50 plan, 38 visits', link: '/plans' },
        { kind: 'expense', repName: reps[0].name, text: 'Expense claim for fuel, EGP 240', link: '/expenses' },
        { kind: 'samples', repName: reps[1].name, text: 'Asks for 30 more units of Mock Product 3', link: '/samples/requests' },
        { kind: 'joint', repName: reps[0].name, text: 'Doctor asked to meet the manager', link: '/joint-visits' },
      ],
      reps: rows,
    };
  };

  const joint = [
    { id: 'jv-1', repId: 'u-mr1', repName: reps[0].name, doctorName: 'Dr Mock 1', requestedFor: new Date(Date.now() + 2 * 864e5).toISOString(), reason: 'Mock: the doctor asked to meet the manager.', status: 'pending', proposedFor: null },
    { id: 'jv-2', repId: 'u-mr2', repName: reps[1].name, doctorName: 'Dr Mock 3', requestedFor: new Date(Date.now() + 3 * 864e5).toISOString(), reason: 'Mock: new product launch.', status: 'pending', proposedFor: null },
    { id: 'jv-3', repId: 'u-mr1', repName: reps[0].name, doctorName: 'Dr Mock 2', requestedFor: new Date(Date.now() - 864e5).toISOString(), reason: 'Mock: complaint about delivery.', status: 'confirmed', proposedFor: null },
  ];

  const available = { p1: 900, p2: 700, p3: 400 };
  const alloc = {}; // month -> { repId -> { productId -> units } }
  const allocOf = (m) => (alloc[m] ??= Object.fromEntries(reps.map((r, i) => [r.id, { p1: 100 - i * 10, p2: 80, p3: 50 }])));
  const allocView = (m) => ({
    month: m, products: prods,
    reps: reps.map((r) => ({ repId: r.id, repName: r.name, units: allocOf(m)[r.id] })),
    batches: prods.map((p, i) => ({ productId: p.id, batch: `B-${i + 1}0${i}`, expiry: `${new Date().getFullYear() + 1}-0${i + 3}-30`, available: available[p.id] })),
  });

  const requests = [
    { id: 'sr-1', repId: 'u-mr1', repName: reps[0].name, productId: 'p1', productName: prods[0].name, units: 60, reason: 'Mock: launch visits next week.', leftInBag: 6, status: 'pending', decidedAt: null, rejectReason: null },
    { id: 'sr-2', repId: 'u-mr2', repName: reps[1].name, productId: 'p3', productName: prods[2].name, units: 30, reason: 'Mock: bag is empty.', leftInBag: 0, status: 'pending', decidedAt: null, rejectReason: null },
    { id: 'sr-3', repId: 'u-mr1', repName: reps[0].name, productId: 'p2', productName: prods[1].name, units: 20, reason: 'Mock: conference.', leftInBag: 12, status: 'approved', decidedAt: new Date().toISOString(), rejectReason: null },
  ];

  const areas = [{ id: 'a1', name: 'Mock Area 1', governorate: 'Mock Governorate' }, { id: 'a2', name: 'Mock Area 2', governorate: 'Mock Governorate' }];
  const pharmacies = [1, 2, 3, 4, 5].map((n) => ({
    id: `ph-${n}`, systemCode: `PH-${20400 + n}`, name: `Mock Pharmacy ${n}`, areaName: n % 2 ? 'Mock Area 1' : 'Mock Area 2', phone: n === 4 ? null : `0100000000${n}`,
    governorate: 'Mock Governorate', address: `${n} Mock Street`, addedBy: n === 5 ? 'Mock Medical Rep 1' : null, appRegistered: n <= 3, doctors: [`Dr Mock ${n}`, ...(n === 1 ? ['Dr Mock 3'] : [])], lastMonthSales: n === 5 ? null : n * 12_500,
  }));

  return function handle(method, path, q, body, c) {
    let m;
    if (method === 'GET' && path === '/district/dashboard') { need(c, 'district.view'); return dashboard(/^\d{4}-\d{2}$/.test(q.get('month') || '') ? q.get('month') : month()); }

    if (method === 'GET' && path === '/joint-visits') {
      need(c, 'joint_visits.manage');
      return page(joint.filter((j) => !q.get('status') || j.status === q.get('status')), q);
    }
    if ((m = /^\/joint-visits\/([^/]+)\/(confirm|propose)$/.exec(path)) && method === 'POST') {
      need(c, 'joint_visits.manage');
      const j = joint.find((x) => x.id === m[1]);
      if (!j) throw new HttpError(404, 'Request not found.');
      if (j.status !== 'pending') throw new HttpError(409, 'This request is already answered.');
      if (m[2] === 'confirm') j.status = 'confirmed';
      else {
        if (!body.at || Number.isNaN(Date.parse(body.at))) throw new HttpError(400, 'Choose a date and time.');
        j.proposedFor = body.at;
      }
      return j;
    }

    if (method === 'GET' && path === '/samples/allocations') { need(c, 'samples.manage'); return allocView(/^\d{4}-\d{2}$/.test(q.get('month') || '') ? q.get('month') : month()); }
    if (method === 'PUT' && path === '/samples/allocations') {
      need(c, 'samples.manage');
      const mo = String(body.month || '');
      if (!/^\d{4}-\d{2}$/.test(mo) || !Array.isArray(body.rows)) throw new HttpError(400, 'Send the month and the rows.');
      const next = Object.fromEntries(reps.map((r) => [r.id, { ...allocOf(mo)[r.id] }]));
      for (const row of body.rows) {
        if (!next[row.repId] || !(row.productId in available)) throw new HttpError(400, 'Unknown rep or product.');
        if (!Number.isInteger(row.units) || row.units < 0) throw new HttpError(400, 'Units must be a whole number, 0 or more.');
        next[row.repId][row.productId] = row.units;
      }
      for (const p of prods) {
        const total = reps.reduce((a, r) => a + next[r.id][p.id], 0);
        if (total > available[p.id]) throw new HttpError(409, `${p.name}: ${total} units allocated, only ${available[p.id]} in the warehouse.`);
      }
      alloc[mo] = next;
      return allocView(mo);
    }

    if (method === 'GET' && path === '/samples/requests') {
      need(c, 'samples.manage');
      return page(requests.filter((r) => !q.get('status') || r.status === q.get('status')), q);
    }
    if ((m = /^\/samples\/requests\/([^/]+)\/decision$/.exec(path)) && method === 'POST') {
      need(c, 'samples.manage');
      const r = requests.find((x) => x.id === m[1]);
      if (!r) throw new HttpError(404, 'Request not found.');
      if (r.status !== 'pending') throw new HttpError(409, 'This request is already decided.');
      if (!body.approve && !String(body.reason || '').trim()) throw new HttpError(400, 'Write a reason to reject.');
      r.status = body.approve ? 'approved' : 'rejected';
      r.rejectReason = body.approve ? null : String(body.reason).trim();
      r.decidedAt = new Date().toISOString();
      return r;
    }
    if (method === 'GET' && path === '/samples/report') {
      need(c, 'samples.manage');
      const from = q.get('from') || `${month()}-01`, to = q.get('to') || new Date().toISOString().slice(0, 10);
      return {
        from, to,
        byProduct: prods.map((p, i) => ({ productId: p.id, name: p.name, units: 498 - i * 120 })),
        byRep: reps.map((r, i) => ({ repId: r.id, repName: r.name, units: 210 - i * 40, doctors: 26 - i * 4, signedPct: 100 })),
      };
    }

    if (method === 'GET' && path === '/pharmacies/areas') { need(c, 'pharmacies.view'); return areas; }
    if (method === 'POST' && path === '/pharmacies/linked') {
      need(c, 'pharmacies.manage');
      const name = String(body?.name || '').trim(), address = String(body?.address || '').trim(), area = areas.find((a) => a.id === body?.areaId);
      if (!name || name.length > 120) throw new HttpError(400, 'Write the pharmacy name (up to 120 characters).');
      if (!address || address.length > 200) throw new HttpError(400, 'Write the address (up to 200 characters).');
      if (!area) throw new HttpError(400, 'Choose an area.');
      const phone = body?.phone ? String(body.phone).trim() : null;
      if (phone && !/^[0-9+ -]{7,20}$/.test(phone)) throw new HttpError(400, 'The phone number is not valid.');
      const n = pharmacies.length + 1;
      const row = { id: `ph-${n}`, systemCode: `PH-${20400 + n}`, name, areaName: area.name, governorate: area.governorate, address, phone, addedBy: 'Mock District Manager', appRegistered: false, doctors: [], lastMonthSales: null };
      pharmacies.push(row);
      return row;
    }
    if (method === 'GET' && path === '/pharmacies/linked') {
      need(c, 'pharmacies.view');
      const s = (q.get('search') || '').toLowerCase();
      return page(pharmacies.filter((p) => !s || p.name.toLowerCase().includes(s) || p.systemCode.toLowerCase().includes(s)), q);
    }
    return undefined;
  };
};
