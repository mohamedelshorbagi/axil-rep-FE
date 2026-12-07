// Mock of what else a medical rep uses: doctor requests, reminders, expenses, targets and marketing requests.
// Clearly fake data; the rules are only the ones the screens need.
'use strict';
const { randomUUID } = require('crypto');

module.exports = function createRep({ HttpError, need, page }) {
  const now = () => new Date().toISOString();
  const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
  const rep = 'u-mr1';
  const requests = [{ id: 'req-1', doctorId: 'd1', doctorName: 'Dr Mock 1', repId: rep, repName: 'Mock Medical Rep 1', visitId: null, kind: 'material', details: 'Mock: wants the dosing leaflet',
    status: 'open', resolvedBy: null, resolvedAt: null, response: null, createdAt: now() }];
  const reminders = [{ id: 'rem-1', userId: rep, doctorId: 'd2', visitId: null, remindAt: new Date(Date.now() + 3600e3).toISOString(), text: 'Mock: call before the visit', doneAt: null, notifiedAt: null, createdAt: now() }];
  const types = { e1: ['Mock travel', 'انتقالات تجريبية'], e2: ['Mock meals', 'وجبات تجريبية'] };
  const claim = (id, typeId, amount, expenseDate, status, rejectReason = null) => ({ id, repId: rep, repName: 'Mock Medical Rep 1', expenseTypeId: typeId, typeNameEn: types[typeId][0], typeNameAr: types[typeId][1],
    amount, expenseDate, description: null, receiptFileId: 'file-receipt', status, decidedBy: null, decidedAt: null, rejectReason, createdAt: now() });
  const expenses = [claim('x-1', 'e1', 150, day(-2), 'submitted'), claim('x-2', 'e2', 90, day(-9), 'rejected', 'Mock: the receipt is unreadable')];
  const marketing = [{ id: 'mk-1', repId: rep, repName: 'Mock Medical Rep 1', doctorId: 'd1', doctorName: 'Dr Mock 1', activity: 'Mock scientific meeting', details: null, plannedDate: day(14),
    requestedAmount: 2500, status: 'approved', decidedBy: 'Mock Admin', decidedAt: now(), rejectReason: null, spentTotal: 0, createdAt: now() }];
  const spends = [];

  return function handle(method, path, q, body, c) {
    let m;
    if (path === '/doctor-requests') {
      need(c, 'field.rep');
      if (method === 'GET') return page(requests.filter((r) => r.repId === c.id && (!q.get('status') || r.status === q.get('status'))), q);
      const r = { id: randomUUID(), doctorId: body.doctorId, doctorName: `Dr Mock ${body.doctorId.slice(1)}`, repId: c.id, repName: c.name, visitId: body.visitId, kind: body.kind, details: body.details,
        status: 'open', resolvedBy: null, resolvedAt: null, response: null, createdAt: now() };
      requests.unshift(r);
      return r;
    }
    if (path === '/reminders') {
      need(c);
      if (method === 'GET') return reminders.filter((r) => r.userId === c.id && !r.doneAt);
      if (!String(body.text || '').trim()) throw new HttpError(400, 'A text is required.');
      const r = { id: randomUUID(), userId: c.id, doctorId: body.doctorId, visitId: body.visitId, remindAt: body.remindAt, text: body.text, doneAt: null, notifiedAt: null, createdAt: now() };
      reminders.push(r);
      return r;
    }
    if ((m = /^\/reminders\/([^/]+)\/done$/.exec(path))) {
      need(c);
      const r = reminders.find((x) => x.id === m[1] && x.userId === c.id);
      if (!r) throw new HttpError(404, 'Reminder not found.');
      r.doneAt = now();
      return r;
    }
    if (path === '/expenses') {
      need(c);
      if (method === 'GET') {
        const list = expenses.filter((x) => (c.perms.includes('expenses.approve') || x.repId === c.id) && (!q.get('status') || x.status === q.get('status')));
        return { ...page(list, q), totalAmount: list.reduce((n, x) => n + x.amount, 0) };
      }
      need(c, 'expenses.submit');
      if (!types[body.expenseTypeId] || !(body.amount > 0) || !body.receiptFileId) throw new HttpError(400, 'Type, amount and receipt are required.');
      const x = { ...claim(randomUUID(), body.expenseTypeId, body.amount, body.expenseDate, 'submitted'), repId: c.id, repName: c.name, description: body.description, receiptFileId: body.receiptFileId };
      expenses.unshift(x);
      return x;
    }
    if (path === '/targets') {
      need(c);
      const l = (metric, amount, achieved) => ({ repId: rep, repName: 'Mock Medical Rep 1', metric, amount, achieved, percent: (achieved / amount) * 100 });
      return { periodStart: q.get('from'), periodEnd: q.get('to'), lines: [l('visits', 80, 52), l('coverage', 90, 71), l('value', 120000, 86500)] };
    }
    if (path === '/marketing/requests') {
      need(c);
      if (method === 'GET') return page(marketing.filter((x) => x.repId === c.id && (!q.get('status') || x.status === q.get('status'))), q);
      need(c, 'marketing.request');
      const x = { id: randomUUID(), repId: c.id, repName: c.name, doctorId: body.doctorId, doctorName: `Dr Mock ${body.doctorId.slice(1)}`, activity: body.activity, details: body.details, plannedDate: body.plannedDate,
        requestedAmount: body.requestedAmount, status: 'pending', decidedBy: null, decidedAt: null, rejectReason: null, spentTotal: 0, createdAt: now() };
      marketing.unshift(x);
      return x;
    }
    if ((m = /^\/marketing\/requests\/([^/]+)\/(cancel|spend)$/.exec(path))) {
      need(c);
      const x = marketing.find((r) => r.id === m[1] && r.repId === c.id);
      if (!x) throw new HttpError(404, 'Request not found.');
      if (m[2] === 'cancel') { if (x.status !== 'pending') throw new HttpError(409, 'Only a pending request can be cancelled.'); x.status = 'cancelled'; return x; }
      if (method === 'GET') return spends.filter((s) => s.requestId === x.id);
      spends.push({ id: randomUUID(), requestId: x.id, amount: body.amount, spentOn: body.spentOn, receiptFileId: null, note: body.note, createdAt: now() });
      x.spentTotal += body.amount;
      return x;
    }
    return undefined;
  };
};
