// Mock routes for orders-to-prepare, doctors/territories and weekly plans. Same rules as server.js:
// in-memory, plain Node, clearly fake data.
'use strict';
const { randomUUID } = require('crypto');

const now = () => new Date().toISOString();
const date = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const isoDay = (d) => new Date(`${d}T00:00:00Z`).getUTCDay() || 7;

module.exports = function createField({ HttpError, need, page, orders, pharmacies, move, recompute, makeOrder, clean, deskSummary }) {
  const notFound = () => new HttpError(404, 'Not found');
  const find = (list, id) => list.find((x) => x.id === id) || (() => { throw notFound(); })();
  const anyOf = (c, perms) => { need(c); if (!perms.some((p) => c.perms.includes(p))) throw new HttpError(403, 'Forbidden'); };

  // ---------- fulfilment ----------
  const deliveryReps = [{ id: 'dr1', fullName: 'Mock Delivery Rep 1', phone: '01500000001' }, { id: 'dr2', fullName: 'Mock Delivery Rep 2', phone: null }];
  const dispatched = {}; // orderId -> deliveryRepId
  const SHORT_STOCK = 3;
  const SHORT_PRODUCT = 'p8'; // batches hold only a few units of this one, so the short-pick flow can be tried
  const qtyOf = (l) => l.qtyAccepted ?? l.qtyRequested;
  function pickPlan(o) {
    const lines = o.lines.filter((l) => qtyOf(l) > 0).map((l) => {
      const qty = qtyOf(l);
      const held = l.productId === SHORT_PRODUCT ? Math.min(qty, SHORT_STOCK) : qty;
      return { productId: l.productId, code: l.code, nameEn: l.nameEn, nameAr: l.nameAr, qty, held, covered: held >= qty,
        parts: held ? [{ batchId: `b-${l.productId}-1`, batchNo: `MB-${99 + Number(l.productId.slice(1))}`, expiryDate: date(200), units: held }] : [] };
    });
    return { order: clean(o), pharmacyName: pharmacies[o.pharmacyId], lines, canDispatch: o.status === 'preparing' && lines.every((l) => l.covered), deliveryRepId: dispatched[o.id] ?? null };
  }

  // ---------- doctors ----------
  const reps = [{ id: 'mr1', fullName: 'Mock Medical Rep 1' }, { id: 'mr2', fullName: 'Mock Medical Rep 2' }];
  const repAreas = { mr1: ['a1', 'a2'], mr2: ['a3'] };
  const pharmacyOptions = [1, 2, 3].map((n) => ({ id: `ph-${n}`, systemCode: `PH-000${n}`, name: pharmacies[`u-ph${n}`], areaId: n === 3 ? 'a3' : 'a2' }));
  const links = { d1: ['ph-1', 'ph-2'], d3: ['ph-3'] };
  const assignments = [];
  const doctor = (id, n, extra) => ({ id, code: `DOC-${String(n).padStart(3, '0')}`, fullName: `Dr Mock ${n}`, title: 'Consultant', specialtyId: n % 2 ? 's1' : 's2',
    classId: n % 3 ? 'c1' : 'c2', areaId: n % 3 === 0 ? 'a3' : 'a2', phone: `0120000100${n}`, clinicAddress: `${n} Sample Clinic Street`, latitude: 30 + n / 1000, longitude: 31 + n / 1000,
    patientsPerWeek: 20 * n, isPrescriber: n % 2 === 1, visitDays: [1, 2, 3, 6, 7], visitFrom: '10:00', visitTo: '14:00', active: true, repId: null, ...extra });
  const doctors = [doctor('d1', 1, { repId: 'mr1' }), doctor('d2', 2, { repId: 'mr1' }), doctor('d3', 3, { repId: 'mr2' }), doctor('d4', 4), doctor('d5', 5, { active: false })];
  for (const d of doctors.filter((x) => x.repId)) assignments.push({ doctorId: d.id, id: randomUUID(), repId: d.repId, assignedAt: `${date(-40)}T09:00:00Z`, assignedBy: 'Mock Admin', endedAt: null, reason: null });
  const repName = (id) => reps.find((r) => r.id === id)?.fullName ?? null;
  const doctorView = (d) => ({ ...d, repName: repName(d.repId), pharmacyCount: (links[d.id] || []).length });
  const linked = (id) => (links[id] || []).map((pid) => { const p = find(pharmacyOptions, pid); return { pharmacyId: p.id, systemCode: p.systemCode, name: p.name, appRegistered: pid === 'ph-1', areaId: p.areaId }; });

  // ---------- weekly plans ----------
  const dayTypes = [
    { code: 'field', nameEn: 'Field work', nameAr: 'عمل ميداني', allowsVisits: true },
    { code: 'office', nameEn: 'Office', nameAr: 'مكتب', allowsVisits: false },
    { code: 'leave', nameEn: 'Leave', nameAr: 'إجازة', allowsVisits: false },
  ];
  // Next Saturday, so the seeded week is in the future.
  const weekStart = date(((6 - new Date().getUTCDay() + 7) % 7) || 7);
  const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const outside = (d, day, time) => !!d && ((d.visitDays?.length && !d.visitDays.includes(isoDay(day))) || (d.visitFrom && (time < d.visitFrom || time > d.visitTo)));
  const classCode = (d) => (d?.classId === 'c1' ? 'A' : d?.classId === 'c2' ? 'B' : null);
  function planItem(day, time, doctorId, pharmacyId, reason = null) {
    const d = doctorId ? find(doctors, doctorId) : null;
    return { id: randomUUID(), day, time, doctorId, pharmacyId, name: d ? d.fullName : find(pharmacyOptions, pharmacyId).name, classCode: classCode(d),
      outsideHours: outside(d, day, time), outsideReason: reason };
  }
  function makePlan(id, repId, status, rejectReason = null) {
    const days = [0, 1, 2, 3, 4].map((n) => {
      const day = addDays(weekStart, n);
      if (n === 3) return { day, dayType: 'office', note: 'Mock team meeting', items: [] };
      return { day, dayType: 'field', note: null, items: n % 2
        ? [planItem(day, '11:00', 'd1', null), planItem(day, '16:00', 'd3', null, 'Mock: doctor asked for an afternoon visit')]
        : [planItem(day, '10:30', 'd2', null), planItem(day, '13:00', null, 'ph-1')] };
    });
    const decided = status === 'approved' || status === 'rejected';
    const event = (name, actor, reason = null) => ({ id: randomUUID(), event: name, actorId: null, actorName: actor, reason, details: null, at: now() });
    return { id, repId, repName: repName(repId), weekStart, status, submittedAt: status === 'draft' ? null : now(), decidedBy: decided ? 'Mock Admin' : null,
      decidedAt: decided ? now() : null, rejectReason, days,
      events: [...(status === 'draft' ? [] : [event('submitted', repName(repId))]), ...(decided ? [event(status, 'Mock Admin', rejectReason)] : [])] };
  }
  const plans = [makePlan('plan-1', 'mr1', 'submitted'), makePlan('plan-2', 'mr2', 'submitted'), makePlan('plan-3', 'mr1', 'approved'),
    makePlan('plan-4', 'mr2', 'rejected', 'Mock: class A doctors are missing')];
  const items = (p) => p.days.flatMap((d) => d.items);
  function stats(p) {
    const all = items(p);
    const seen = new Set(all.filter((i) => i.doctorId).map((i) => i.doctorId));
    const classA = doctors.filter((d) => d.active && d.repId === p.repId && d.classId === 'c1');
    return { visits: all.length, doctors: seen.size, pharmacyVisits: all.filter((i) => i.pharmacyId).length, outsideHours: all.filter((i) => i.outsideHours).length,
      classATotal: classA.length, classACovered: classA.filter((d) => seen.has(d.id)).length };
  }
  const planView = (p) => ({ ...p, stats: stats(p) });

  // ---------- the rep's own plan ----------
  const repOf = (c) => (c.id === 'u-mr1' ? 'mr1' : c.id);
  const today = () => new Date().toISOString().slice(0, 10);
  const thisWeek = () => addDays(today(), -new Date().getUTCDay());
  // an approved plan for the current week, so Today has something to show
  plans.push({ id: 'plan-now', repId: 'mr1', repName: repName('mr1'), weekStart: thisWeek(), status: 'approved', submittedAt: now(), decidedBy: 'Mock Admin', decidedAt: now(), rejectReason: null, events: [],
    days: [0, 1, 2, 3, 4, 5, 6].map((n) => { const day = addDays(thisWeek(), n); return { day, dayType: 'field', note: null, items: [planItem(day, '10:30', 'd1', null), planItem(day, '12:00', 'd2', null), planItem(day, '13:30', null, 'ph-1')] }; }) });
  const myDoctors = (c) => doctors.filter((d) => d.active && d.repId === repOf(c));
  const planOptions = (c) => ({ dayTypes, pharmacies: pharmacyOptions.map(({ id, systemCode, name }) => ({ id, systemCode, name })),
    doctors: myDoctors(c).map((d) => ({ id: d.id, name: d.fullName, classCode: classCode(d), visitDays: d.visitDays, visitFrom: d.visitFrom, visitTo: d.visitTo })) });
  const myPlan = (c, week) => plans.find((p) => p.repId === repOf(c) && p.weekStart === week);
  function storePlan(c, week, days) {
    let p = myPlan(c, week);
    if (p && (p.status === 'submitted' || p.status === 'approved')) throw new HttpError(409, 'A submitted plan cannot be changed. Wait for the decision');
    if (!p) { p = { id: randomUUID(), repId: repOf(c), repName: c.name, weekStart: week, submittedAt: null, decidedBy: null, decidedAt: null, rejectReason: null, events: [] }; plans.push(p); }
    p.status = 'draft';
    p.days = days.map((d) => ({ day: d.day, dayType: d.dayType, note: d.note ?? null, items: d.items.map((i) => planItem(d.day, i.time, i.doctorId, i.pharmacyId, i.outsideReason)) }));
    return p;
  }
  function mine(method, path, body, c) {
    need(c, 'plans.edit');
    let m;
    if (path === '/plans/mine/options') return planOptions(c);
    if (path === '/plans/mine/overview') return { weeks: [0, 7, 14].map((n) => { const weekStart = addDays(thisWeek(), n); const p = myPlan(c, weekStart); return { weekStart, plan: p ? planView(p) : null }; }) };
    if ((m = /^\/plans\/mine\/([\d-]+)\/options$/.exec(path))) {
      const route = (code, name, ids, metres) => ({ code, name, totalMetres: metres, dayMetres: [], outsideHours: 0,
        content: { days: [0, 1, 2, 3, 4].map((n) => ({ day: addDays(m[1], n), dayType: 'field', note: null, items: [] })).map((d) => ({ ...d,
          items: ids.filter((id) => !outside(find(doctors, id), d.day, '11:00')).map((id, i) => ({ time: `${11 + i}:00`, doctorId: id, pharmacyId: null, outsideReason: null })) })) } });
      const ids = myDoctors(c).map((d) => d.id);
      return { weekStart: m[1], distanceSource: 'mock', skipped: [], options: ids.length ? [route('A', 'Mock route A', ids, 42000), route('B', 'Mock route B', [...ids].reverse(), 51500)] : [] };
    }
    if ((m = /^\/plans\/mine\/([\d-]+)\/copy-from\/([\d-]+)$/.exec(path))) {
      const source = myPlan(c, m[2]);
      if (!source) throw new HttpError(400, 'That week has nothing to copy');
      const shift = Math.round((Date.parse(m[1]) - Date.parse(m[2])) / 864e5);
      return { plan: planView(storePlan(c, m[1], source.days.map((d) => ({ ...d, day: addDays(d.day, shift) })))), skipped: [] };
    }
    if ((m = /^\/plans\/mine\/([\d-]+)\/submit$/.exec(path))) {
      const p = myPlan(c, m[1]);
      if (!p || !items(p).length) throw new HttpError(400, 'Add at least one visit before sending the plan');
      if (p.status === 'submitted' || p.status === 'approved') throw new HttpError(409, 'The plan was already sent');
      Object.assign(p, { status: 'submitted', submittedAt: now() });
      return planView(p);
    }
    if ((m = /^\/plans\/mine\/([\d-]+)$/.exec(path))) {
      if (method === 'PUT') return planView(storePlan(c, m[1], body.days));
      const p = myPlan(c, m[1]);
      if (!p) throw new HttpError(404, 'No plan');
      return planView(p);
    }
    throw new HttpError(404, 'Not found');
  }

  // Orders the warehouse can work on, besides the one server.js already seeds as accepted.
  makeOrder('u-ph1', 'accepted', [{ productId: SHORT_PRODUCT, qty: 6 }, { productId: 'p2', qty: 4 }], 'credit', { createdAt: `${date(-1)}T08:00:00Z` });
  makeOrder('u-ph3', 'preparing', [{ productId: 'p3', qty: 8 }, { productId: 'p4', qty: 1 }], 'cash', { createdAt: `${date(-1)}T10:00:00Z` });

  /** Returns undefined when the path is not one of these routes. */
  return function handle(method, path, q, body, c) {
    let m;

    if (path.startsWith('/fulfilment/')) {
      need(c, 'fulfilment.manage');
      if (path === '/fulfilment/delivery-reps') return deliveryReps;
      if (path === '/fulfilment/orders') {
        const list = orders.filter((o) => o.status === q.get('status')).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        return page(list.map(deskSummary), q);
      }
      if ((m = /^\/fulfilment\/orders\/([^/]+)(?:\/(prepare|short-pick|dispatch))?$/.exec(path))) {
        const o = find(orders, m[1]);
        if (method === 'GET' && !m[2]) return pickPlan(o);
        if (m[2] === 'prepare') {
          if (o.status !== 'accepted') throw new HttpError(409, 'Order is not waiting to be prepared');
          move(o, 'preparing', c.name); return pickPlan(o);
        }
        if (m[2] === 'short-pick') {
          if (o.status !== 'preparing') throw new HttpError(409, 'Order is not being prepared');
          const rest = [];
          for (const e of body.lines || []) {
            const l = o.lines.find((x) => x.productId === e.productId);
            if (!l) continue;
            if (qtyOf(l) > e.qty) rest.push({ productId: l.productId, qty: qtyOf(l) - e.qty });
            l.qtyAccepted = e.qty;
          }
          recompute(o);
          const pre = rest.length ? makeOrder(o.pharmacyId, 'preorder', rest, o.paymentMethod, { parentOrderId: o.id }) : null;
          return { plan: pickPlan(o), preorderId: pre?.id ?? null };
        }
        if (m[2] === 'dispatch') {
          if (!pickPlan(o).canDispatch) throw new HttpError(409, 'Order cannot be dispatched yet');
          find(deliveryReps, body.deliveryRepId);
          dispatched[o.id] = body.deliveryRepId; move(o, 'ontheway', c.name); return pickPlan(o);
        }
      }
    }

    if (path === '/doctors' && method === 'GET') {
      anyOf(c, ['doctors.view', 'doctors.manage']);
      const s = (q.get('search') || '').toLowerCase();
      const same = (key, value) => !q.get(key) || q.get(key) === value;
      const list = doctors.filter((d) => (q.get('includeInactive') === 'true' || d.active) && (!s || `${d.fullName} ${d.code}`.toLowerCase().includes(s))
        && same('areaId', d.areaId) && same('specialtyId', d.specialtyId) && same('classId', d.classId) && same('repId', d.repId)
        && (q.get('unassigned') !== 'true' || !d.repId));
      const own = c.perms.includes('field.rep') && !c.perms.includes('doctors.manage');
      return page(list.filter((d) => !own || d.repId === repOf(c)).map(doctorView), q);
    }
    if (path === '/doctors' && method === 'POST') {
      need(c, 'doctors.manage');
      const d = { ...body, id: randomUUID(), repId: null }; doctors.push(d); return doctorView(d);
    }
    if (path === '/doctors/lookups/reps') { need(c, 'doctors.manage'); return reps; }
    if (path === '/doctors/lookups/pharmacies') {
      need(c, 'doctors.manage');
      const s = (q.get('search') || '').toLowerCase();
      return pharmacyOptions.filter((p) => !s || `${p.name} ${p.systemCode}`.toLowerCase().includes(s));
    }
    if ((m = /^\/doctors\/([^/]+)(?:\/(pharmacies|rep|assignments)(?:\/([^/]+))?)?$/.exec(path))) {
      anyOf(c, ['doctors.view', 'doctors.manage']);
      const d = find(doctors, m[1]);
      if (method !== 'GET') need(c, 'doctors.manage');
      if (method === 'GET' && !m[2]) return doctorView(d);
      if (method === 'PUT' && !m[2]) { Object.assign(d, body); return doctorView(d); }
      if (m[2] === 'pharmacies') {
        if (method === 'POST') links[d.id] = [...new Set([...(links[d.id] || []), find(pharmacyOptions, body.pharmacyId).id])];
        if (method === 'DELETE') links[d.id] = (links[d.id] || []).filter((x) => x !== m[3]);
        return linked(d.id);
      }
      if (m[2] === 'rep' && method === 'PUT') {
        for (const a of assignments) if (a.doctorId === d.id && !a.endedAt) a.endedAt = now();
        d.repId = body.repId;
        if (body.repId) assignments.push({ doctorId: d.id, id: randomUUID(), repId: body.repId, assignedAt: now(), assignedBy: c.name, endedAt: null, reason: body.reason });
        return doctorView(d);
      }
      if (m[2] === 'assignments') return assignments.filter((a) => a.doctorId === d.id).reverse().map(({ doctorId, ...a }) => ({ ...a, repName: repName(a.repId) }));
    }
    if ((m = /^\/reps\/([^/]+)\/areas$/.exec(path))) {
      need(c, 'doctors.manage');
      if (method === 'PUT') repAreas[m[1]] = body.areaIds;
      return repAreas[m[1]] || [];
    }

    if (path.startsWith('/plans/mine/')) return mine(method, path, body, c);

    if (path === '/plans') {
      need(c, 'plans.review');
      const list = plans.filter((p) => (!q.get('status') || p.status === q.get('status')) && (!q.get('repId') || p.repId === q.get('repId'))
        && (!q.get('weekStart') || p.weekStart === q.get('weekStart')));
      return page(list.map((p) => ({ id: p.id, repId: p.repId, repName: p.repName, weekStart: p.weekStart, status: p.status, submittedAt: p.submittedAt,
        visits: stats(p).visits, outsideHours: stats(p).outsideHours })), q);
    }
    if ((m = /^\/plans\/([^/]+)(?:\/(options|approve|reject))?$/.exec(path))) {
      need(c, 'plans.review');
      const p = find(plans, m[1]);
      if (!m[2]) return planView(p);
      if (m[2] === 'options') {
        return { dayTypes, pharmacies: pharmacyOptions.map(({ id, systemCode, name }) => ({ id, systemCode, name })),
          doctors: doctors.filter((d) => d.active).map((d) => ({ id: d.id, name: d.fullName, classCode: classCode(d), visitDays: d.visitDays, visitFrom: d.visitFrom, visitTo: d.visitTo })) };
      }
      if (p.status !== 'submitted') throw new HttpError(409, 'This plan was already decided');
      if (m[2] === 'reject') {
        if (String(body.reason || '').trim().length < 10) throw new HttpError(400, 'A reason of at least 10 characters is required');
        Object.assign(p, { status: 'rejected', rejectReason: body.reason });
      } else {
        if (body.changes) {
          p.days = body.changes.days.map((d) => ({ day: d.day, dayType: d.dayType, note: d.note, items: d.items.map((i) => planItem(d.day, i.time, i.doctorId, i.pharmacyId, i.outsideReason)) }));
        }
        p.status = 'approved';
      }
      Object.assign(p, { decidedBy: c.name, decidedAt: now() });
      p.events.push({ id: randomUUID(), event: p.status, actorId: c.id, actorName: c.name, reason: p.rejectReason, details: null, at: p.decidedAt });
      return planView(p);
    }

    return undefined;
  };
};
