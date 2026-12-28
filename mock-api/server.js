// Local mock of the axil-rep-BE REST API, for developing and testing the front end without the backend.
// Plain Node, no dependencies. In-memory only: restart to reset. All data is clearly fake.
// Listens on :5131 (5130 belongs to the real backend). `npm run start:mock` points /api here.
'use strict';
const http = require('http');
const { randomUUID } = require('crypto');
const createAdmin = require('./admin');
const createField = require('./field');
const createNotifications = require('./notifications');
const createSalesAreas = require('./sales-areas');
const createCheckIns = require('./check-ins');
const createPharmacyStock = require('./pharmacy-stock');
const createVisits = require('./visits');
const createDecks = require('./decks');
const createRep = require('./rep');
const createDistrict = require('./district');

const PORT = Number(process.env.MOCK_PORT || 5131);
const PASSWORD = 'Mock#123';
const SPECIAL_THRESHOLD = 5000;
const CASH_PCT = 2;
const POINT_VALUE = 0.1;
const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const now = () => new Date().toISOString();
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();

// ---------- seed data ----------
const MODULES = ['orders', 'warehouse', 'catalog', 'doctors', 'weekly_plans', 'visits', 'decks', 'marketing', 'targets'].map((code, i) => ({ code, nameEn: code[0].toUpperCase() + code.slice(1), nameAr: code, enabled: true, sortOrder: i }));
const ALL_PERMS = ['orders.desk', 'orders.special_discount.decide', 'inventory.view', 'inventory.manage', 'catalog.manage', 'catalog.availability',
  'registrations.review', 'hierarchy.view', 'hierarchy.manage', 'users.manage', 'roles.manage', 'modules.manage', 'pricing.manage', 'master_data.manage', 'audit.view',
  'fulfilment.manage', 'doctors.view', 'doctors.manage', 'plans.review', 'sms.view', 'sms.resend', 'sales_areas.manage', 'deliveries.view', 'pharmacy_stock.view', 'pharmacy_stock.record', 'field.manage', 'decks.manage'];
const USERS = {
  'pharmacy@mock.test': { id: 'u-ph1', name: 'Mock Pharmacy One', roles: ['pharmacy'], perms: [] },
  'tele@mock.test': { id: 'u-ts1', name: 'Mock Tele Sales', roles: ['tele_sales'], perms: ['orders.desk'] },
  'sales.manager@mock.test': { id: 'u-sm1', name: 'Mock Sales Manager', roles: ['sales_manager'], perms: ['orders.special_discount.decide', 'orders.desk'] },
  'keeper@mock.test': { id: 'u-wk1', name: 'Mock Keeper', roles: ['warehouse'], perms: ['inventory.view', 'inventory.manage', 'fulfilment.manage'] },
  'district.manager@mock.test': { id: 'u-dm1', name: 'Mock District Manager', roles: ['district_manager'], perms: ['doctors.view', 'doctors.manage', 'plans.review', 'district.view', 'joint_visits.manage', 'samples.manage', 'pharmacies.view','pharmacies.manage', 'field.manage', 'reports.view', 'targets.view', 'targets.manage', 'expenses.approve', 'marketing.manage'] },
  'med.rep@mock.test': { id: 'u-mr1', name: 'Mock Medical Rep 1', roles: ['medical_rep'], perms: ['field.rep', 'doctors.view', 'plans.edit', 'marketing.request', 'expenses.submit', 'targets.view', 'pharmacy_stock.record'] },
  'admin@mock.test': { id: 'u-ad1', name: 'Mock Admin', roles: ['admin'], perms: ALL_PERMS },
};
const PHARMACIES = { 'u-ph1': 'Mock Pharmacy One', 'u-ph2': 'Mock Pharmacy Two', 'u-ph3': 'Mock Pharmacy Three' };

const LINES = [
  { id: 'l1', code: 'LINE-A', nameEn: 'Mock Line A', nameAr: 'خط تجريبي أ', active: true, parentId: null, kind: null, sortOrder: 1 },
  { id: 'l2', code: 'LINE-B', nameEn: 'Mock Line B', nameAr: 'خط تجريبي ب', active: true, parentId: null, kind: null, sortOrder: 2 },
];
const products = Array.from({ length: 14 }, (_, i) => ({
  id: `p${i + 1}`, code: `MOCK-${String(i + 1).padStart(3, '0')}`, lineId: i % 2 ? 'l2' : 'l1',
  nameEn: `Mock Product ${i + 1}`, nameAr: `منتج تجريبي ${i + 1}`, dose: `${(i + 1) * 50} mg`, pack: `${10 + i} tablets`,
  pharmacyPrice: 40 + i * 35, publicPrice: 55 + i * 40, productDiscountPct: i % 3 === 0 ? 10 : i % 3 === 1 ? 5 : 0,
  descriptionEn: 'Fake description for UI testing.', descriptionAr: null, useEn: null, useAr: null, howToEn: null, howToAr: null, storageEn: null, storageAr: null,
  availabilityOverride: 'auto', active: true, stock: i === 4 || i === 9 ? 0 : 200,
}));
const productView = (p) => {
  const { stock, ...rest } = p;
  const out = p.availabilityOverride === 'unavailable' || (p.availabilityOverride === 'auto' && stock <= 0);
  return { ...rest, preOrder: out, availableStock: stock };
};

const orders = [];
const timelines = {}; // orderId -> [{fromStatus,toStatus,at,changedBy,reason,byPharmacy}]
const specials = {}; // orderId -> request
const carts = [];
let orderNo = 1000;

function price(lines, method, pointsToUse) {
  const priced = lines.map((l) => {
    const p = products.find((x) => x.id === l.productId);
    const unitNet = r2(p.pharmacyPrice * (1 - p.productDiscountPct / 100));
    return { productId: p.id, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, qty: l.qty, unitPrice: p.pharmacyPrice,
      productDiscountPct: p.productDiscountPct, unitNetPrice: unitNet, lineGross: r2(p.pharmacyPrice * l.qty), lineNet: r2(unitNet * l.qty) };
  });
  const gross = r2(priced.reduce((s, l) => s + l.lineGross, 0));
  const subtotal = r2(priced.reduce((s, l) => s + l.lineNet, 0));
  const cashPct = method === 'cash' ? CASH_PCT : 0;
  const cashDiscount = r2((subtotal * cashPct) / 100);
  const pointsValue = r2(Math.min(pointsToUse * POINT_VALUE, subtotal - cashDiscount));
  return { lines: priced, gross, productDiscount: r2(gross - subtotal), subtotal, cashDiscountPct: cashPct, cashDiscount,
    pointsUsed: pointsValue / POINT_VALUE, pointsValue, net: r2(subtotal - cashDiscount - pointsValue), canAskSpecialDiscount: subtotal >= SPECIAL_THRESHOLD };
}

function makeOrder(pharmacyId, status, lines, method = 'cash', extra = {}) {
  const pr = price(lines, method, extra.points || 0);
  const o = { id: randomUUID(), orderNo: ++orderNo, pharmacyId, status, paymentMethod: method, note: extra.note ?? null, parentOrderId: extra.parentOrderId ?? null,
    gross: pr.gross, productDiscount: pr.productDiscount, cashDiscountPct: pr.cashDiscountPct, cashDiscount: pr.cashDiscount, specialDiscount: 0,
    pointsUsed: pr.pointsUsed, pointsValue: pr.pointsValue, net: pr.net, createdAt: extra.createdAt || now(), placedByRep: false,
    lines: pr.lines.map((l) => ({ productId: l.productId, code: l.code, nameEn: l.nameEn, nameAr: l.nameAr, qtyRequested: l.qty, qtyAccepted: null,
      unitPrice: l.unitPrice, productDiscountPct: l.productDiscountPct, unitNetPrice: l.unitNetPrice })) };
  orders.push(o);
  timelines[o.id] = [{ fromStatus: null, toStatus: status, at: o.createdAt, changedBy: PHARMACIES[pharmacyId], reason: null, byPharmacy: true }];
  return o;
}
function recompute(o) {
  const lines = o.lines.map((l) => ({ productId: l.productId, qty: l.qtyAccepted ?? l.qtyRequested }));
  const pr = price(lines, o.paymentMethod, o.pointsUsed);
  Object.assign(o, { gross: pr.gross, productDiscount: pr.productDiscount, cashDiscount: pr.cashDiscount, pointsValue: pr.pointsValue });
  o.net = r2(o.gross - o.productDiscount - o.cashDiscount - o.specialDiscount - o.pointsValue);
}
function move(o, to, by, reason = null, byPharmacy = false) {
  timelines[o.id].push({ fromStatus: o.status, toStatus: to, at: now(), changedBy: by, reason, byPharmacy });
  o.status = to;
}

makeOrder('u-ph1', 'delivered', [{ productId: 'p1', qty: 3 }, { productId: 'p2', qty: 2 }], 'cash', { createdAt: ago(240) });
makeOrder('u-ph1', 'requested', [{ productId: 'p3', qty: 5 }], 'credit', { createdAt: ago(5) });
makeOrder('u-ph1', 'preorder', [{ productId: 'p5', qty: 4 }], 'cash', { createdAt: ago(3) });
makeOrder('u-ph2', 'requested', [{ productId: 'p14', qty: 12 }], 'credit', { createdAt: ago(2) }); // big: eligible for special discount
makeOrder('u-ph2', 'accepted', [{ productId: 'p6', qty: 2 }], 'cash', { createdAt: ago(30) });
makeOrder('u-ph3', 'cancelled', [{ productId: 'p7', qty: 1 }], 'cash', { createdAt: ago(100) });
const seededAwaiting = makeOrder('u-ph3', 'requested', [{ productId: 'p13', qty: 15 }], 'credit', { createdAt: ago(8) });
specials[seededAwaiting.id] = { id: randomUUID(), orderId: seededAwaiting.id, status: 'pending', note: 'Regular customer, large basket.', requestedAt: ago(7),
  decisionKind: null, decisionValue: null, amount: null, rejectReason: null, decidedAt: null };
move(seededAwaiting, 'awaiting', PHARMACIES['u-ph3'], null, true);

// ---------- helpers ----------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function tokens(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: u.id, name: u.name, locale: 'en', role: u.roles, permission: u.perms, scope: [], exp })}.mock`;
  const refresh = `mock-refresh-${u.id}`;
  return { accessToken: access, accessTokenExpiresAt: new Date(exp * 1000).toISOString(), refreshToken: refresh,
    refreshTokenExpiresAt: new Date(Date.now() + 7 * 864e5).toISOString() };
}
function caller(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return null;
  try {
    const c = JSON.parse(Buffer.from(m[1].split('.')[1], 'base64url').toString());
    return { id: c.sub, name: c.name, roles: [].concat(c.role || []), perms: [].concat(c.permission || []) };
  } catch { return null; }
}
const page = (arr, q) => ({ items: arr.slice(Number(q.get('skip') || 0), Number(q.get('skip') || 0) + Number(q.get('take') || 20)), total: arr.length });
const sortNew = (a) => [...a].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
const summary = (o) => ({ id: o.id, orderNo: o.orderNo, status: o.status, paymentMethod: o.paymentMethod, net: o.net, createdAt: o.createdAt,
  parentOrderId: o.parentOrderId, placedByRep: o.placedByRep, lineCount: o.lines.length });
const clean = (o) => { const { placedByRep, ...rest } = o; return rest; };
const deskSummary = (o) => ({ ...summary(o), pharmacyId: o.pharmacyId, pharmacyName: PHARMACIES[o.pharmacyId], areaId: null });
const deskDetail = (o) => ({ order: clean(o), pharmacyName: PHARMACIES[o.pharmacyId], areaId: null,
  timeline: timelines[o.id].map(({ fromStatus, toStatus, at, changedBy, reason }) => ({ fromStatus, toStatus, at, changedBy, reason })) });
function specialStatus(o) {
  const req = specials[o.id] || null;
  return { canAsk: !req && o.status === 'requested' && o.net + o.pointsValue >= SPECIAL_THRESHOLD, threshold: SPECIAL_THRESHOLD, request: req };
}
function specialDetail(o) { return { request: specials[o.id], order: clean(o), pharmacyName: PHARMACIES[o.pharmacyId], areaId: null }; }
function cartView(lines, id = null, name = null) {
  const views = [], unavailable = [];
  for (const l of lines) {
    const p = products.find((x) => x.id === l.productId);
    if (!p || !p.active || p.availabilityOverride === 'unavailable') { unavailable.push(l.productId); continue; }
    views.push({ productId: p.id, qty: l.qty, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, unitPrice: p.pharmacyPrice,
      unitNetPrice: r2(p.pharmacyPrice * (1 - p.productDiscountPct / 100)), preOrder: productView(p).preOrder });
  }
  return { id, name, lines: views, unavailable };
}

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const need = (c, perm) => { if (!c) throw new HttpError(401, 'Sign in'); if (perm && !c.perms.includes(perm)) throw new HttpError(403, 'Forbidden'); return c; };
const orderOr404 = (id) => orders.find((o) => o.id === id) || (() => { throw new HttpError(404, 'Order not found'); })();
const conflict = (m) => new HttpError(409, m);

const admin = createAdmin({ HttpError, need, page, products, lines: LINES, modules: MODULES, users: USERS, permissions: ALL_PERMS });
const field = createField({ HttpError, need, page, orders, pharmacies: PHARMACIES, move, recompute, makeOrder, clean, deskSummary });
const notifications = createNotifications({ HttpError, need, page });
// Tried in order; each answers undefined for a path that is not its own (null is a real, empty answer).
const decksMock = createDecks({ HttpError, need });
const features = [
  (method, path, q, body, c) => notifications(method, path, q, c),
  createSalesAreas({ HttpError, need, page }),
  createCheckIns({ HttpError, need, page }),
  createPharmacyStock({ HttpError, need, products }),
  decksMock, // before visits: it serves the content of presentation files
  createVisits({ HttpError, need, page, products, presentationsOf: decksMock.presentationsOf }),
  createDistrict({ HttpError, need, page }),
  createRep({ HttpError, need, page }),
  field,
  admin,
];

// The registration form is sent as multipart: keep the text fields, ignore the files.
function readBody(raw, type) {
  if (!raw) return {};
  if (!type.startsWith('multipart/form-data')) {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  return Object.fromEntries([...raw.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map((m) => [m[1], m[2]]));
}

// ---------- routes ----------
function handle(method, path, q, body, req) {
  let m;
  const c = caller(req);

  if (method === 'GET' && path === '/config') return { companyName: 'Mock Pharma Co', logoUrl: '', defaultLocale: 'en', supportedLocales: ['en', 'ar'], modules: MODULES };

  // auth
  if (method === 'POST' && path === '/auth/login') {
    const u = USERS[String(body.identifier || '').toLowerCase()];
    if (!u || body.password !== PASSWORD) throw new HttpError(401, 'Invalid credentials');
    return tokens(u);
  }
  if (method === 'POST' && path === '/auth/refresh') {
    const u = Object.values(USERS).find((x) => `mock-refresh-${x.id}` === body.refreshToken);
    if (!u) throw new HttpError(401, 'Invalid refresh token');
    return tokens(u);
  }
  if (method === 'POST' && path === '/auth/logout') return null;

  // catalog
  if (method === 'GET' && path === '/catalog/products') {
    need(c);
    const s = (q.get('search') || '').toLowerCase();
    let list = products.filter((p) => (q.get('includeInactive') === 'true' || p.active) && (!q.get('lineId') || p.lineId === q.get('lineId'))
      && (!s || p.nameEn.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)));
    return page(list.map(productView), q);
  }
  if (method === 'PUT' && (m = /^\/admin\/products\/([^/]+)\/availability$/.exec(path))) {
    need(c, 'catalog.availability');
    const p = products.find((x) => x.id === m[1]); if (!p) throw new HttpError(404, 'Not found');
    p.availabilityOverride = body.value; return productView(p);
  }

  // pharmacy orders
  if (method === 'POST' && path === '/orders/quote') {
    need(c);
    const inStock = [], out = [];
    for (const l of body.lines || []) (productView(products.find((p) => p.id === l.productId)).preOrder ? out : inStock).push(l);
    return { main: inStock.length ? { status: 'requested', price: price(inStock, body.paymentMethod, body.pointsToUse || 0) } : null,
      preOrder: out.length ? { status: 'preorder', price: price(out, body.paymentMethod, 0) } : null };
  }
  if (method === 'POST' && path === '/orders') {
    need(c);
    if (!body.lines?.length) throw new HttpError(400, 'Cart is empty');
    const dup = orders.filter((o) => o.pharmacyId === c.id && o.clientOrderId === body.clientOrderId);
    if (body.clientOrderId && dup.length) return dup.map(clean);
    const inStock = [], out = [];
    for (const l of body.lines) (productView(products.find((p) => p.id === l.productId)).preOrder ? out : inStock).push(l);
    const placed = [];
    if (inStock.length) placed.push(makeOrder(c.id, 'requested', inStock, body.paymentMethod, { note: body.note, points: body.pointsToUse }));
    if (out.length) placed.push(makeOrder(c.id, 'preorder', out, body.paymentMethod, { note: body.note, parentOrderId: placed[0]?.id }));
    placed.forEach((o) => (o.clientOrderId = body.clientOrderId));
    return placed.map(clean);
  }
  if (method === 'GET' && path === '/orders') {
    need(c);
    const list = sortNew(orders.filter((o) => o.pharmacyId === c.id && (!q.get('status') || o.status === q.get('status'))));
    return page(list.map(summary), q);
  }
  if ((m = /^\/orders\/([^/]+)(?:\/(timeline|cancel|reorder|special-discount))?$/.exec(path))) {
    need(c);
    const o = orderOr404(m[1]);
    if (o.pharmacyId !== c.id) throw new HttpError(404, 'Order not found');
    if (method === 'GET' && !m[2]) return clean(o);
    if (method === 'GET' && m[2] === 'timeline') return timelines[o.id].map((t) => ({ fromStatus: t.fromStatus, toStatus: t.toStatus, at: t.at, byPharmacy: t.byPharmacy, reason: t.reason }));
    if (method === 'POST' && m[2] === 'cancel') {
      if (!['requested', 'awaiting', 'preorder'].includes(o.status)) throw conflict('Order can no longer be cancelled');
      move(o, 'cancelled', c.name, body.reason, true); return clean(o);
    }
    if (method === 'POST' && m[2] === 'reorder') return cartView(o.lines.map((l) => ({ productId: l.productId, qty: l.qtyRequested })));
    if (m[2] === 'special-discount') {
      if (method === 'GET') return specialStatus(o);
      if (!specialStatus(o).canAsk) throw conflict('A special discount cannot be requested for this order');
      specials[o.id] = { id: randomUUID(), orderId: o.id, status: 'pending', note: body.note || null, requestedAt: now(), decisionKind: null, decisionValue: null, amount: null, rejectReason: null, decidedAt: null };
      move(o, 'awaiting', c.name, null, true); return specialStatus(o);
    }
  }
  if (method === 'GET' && path === '/saved-carts') { need(c); return carts.filter((x) => x.owner === c.id).map(({ owner, ...x }) => x); }
  if (method === 'POST' && path === '/saved-carts') {
    need(c); const x = { id: randomUUID(), owner: c.id, name: body.name, lines: body.lines, updatedAt: now() }; carts.push(x);
    return cartView(x.lines, x.id, x.name);
  }
  if ((m = /^\/saved-carts\/([^/]+)$/.exec(path))) {
    need(c); const i = carts.findIndex((x) => x.id === m[1] && x.owner === c.id); if (i < 0) throw new HttpError(404, 'Not found');
    if (method === 'GET') return cartView(carts[i].lines, carts[i].id, carts[i].name);
    if (method === 'DELETE') { carts.splice(i, 1); return null; }
  }

  // tele sales desk
  if (method === 'GET' && path === '/desk/orders') {
    need(c, 'orders.desk');
    let list = orders.filter((o) => (!q.get('status') || o.status === q.get('status')) && (!q.get('orderNo') || o.orderNo === Number(q.get('orderNo'))));
    return page(sortNew(list).map(deskSummary), q);
  }
  if ((m = /^\/desk\/orders\/([^/]+)(?:\/(quantities|accept|reject|cancel))?$/.exec(path))) {
    need(c, 'orders.desk');
    const o = orderOr404(m[1]);
    if (method === 'GET' && !m[2]) return deskDetail(o);
    if (method === 'PUT' && m[2] === 'quantities') {
      if (o.status !== 'requested') throw conflict('Order is no longer in the queue');
      for (const e of body.lines || []) { const l = o.lines.find((x) => x.productId === e.productId); if (l) l.qtyAccepted = e.qty; }
      recompute(o); timelines[o.id].push({ fromStatus: o.status, toStatus: o.status, at: now(), changedBy: c.name, reason: body.reason, byPharmacy: false });
      return deskDetail(o);
    }
    if (method === 'POST' && m[2] === 'accept') {
      if (o.status !== 'requested') throw conflict('Order is no longer in the queue');
      o.lines.forEach((l) => { l.qtyAccepted ??= l.qtyRequested; }); move(o, 'accepted', c.name); return deskDetail(o);
    }
    if (method === 'POST' && m[2] === 'reject') {
      if (!['requested', 'awaiting'].includes(o.status)) throw conflict('Order cannot be rejected now');
      if (!String(body.reason || '').trim()) throw new HttpError(400, 'A reason is required');
      move(o, 'rejected', c.name, body.reason); return deskDetail(o);
    }
    if (method === 'POST' && m[2] === 'cancel') {
      if (!['preorder', 'requested', 'awaiting'].includes(o.status)) throw conflict('Order cannot be cancelled now');
      move(o, 'cancelled', c.name, body.reason); return deskDetail(o);
    }
  }

  // special discounts (sales manager)
  if (method === 'GET' && path === '/special-discounts') {
    need(c, 'orders.special_discount.decide');
    const items = Object.values(specials).filter((s) => !q.get('status') || s.status === q.get('status')).map((s) => {
      const o = orderOr404(s.orderId);
      return { orderId: o.id, orderNo: o.orderNo, orderStatus: o.status, requestStatus: s.status, pharmacyName: PHARMACIES[o.pharmacyId], areaId: null, orderNet: o.net, note: s.note, requestedAt: s.requestedAt };
    }).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return page(items, q);
  }
  if ((m = /^\/special-discounts\/([^/]+)(?:\/(approve|reject))?$/.exec(path))) {
    need(c, 'orders.special_discount.decide');
    const o = orderOr404(m[1]); const s = specials[o.id]; if (!s) throw new HttpError(404, 'No request');
    if (method === 'GET' && !m[2]) return specialDetail(o);
    if (s.status !== 'pending' || o.status !== 'awaiting') throw conflict('This request was already decided');
    if (m[2] === 'approve') {
      const base = r2(o.gross - o.productDiscount - o.cashDiscount);
      const amount = body.kind === 'percent' ? r2((base * body.value) / 100) : r2(body.value);
      if (!(body.value > 0) || amount > base || r2(base - amount - o.pointsValue) < 0) throw new HttpError(400, 'Invalid discount');
      Object.assign(s, { status: 'approved', decisionKind: body.kind, decisionValue: body.value, amount, decidedAt: now() });
      o.specialDiscount = amount; o.net = r2(base - amount - o.pointsValue); move(o, 'requested', c.name, 'Special discount approved');
      return specialDetail(o);
    }
    if (m[2] === 'reject') {
      if (!String(body.reason || '').trim()) throw new HttpError(400, 'A reason is required');
      Object.assign(s, { status: 'rejected', rejectReason: body.reason, decidedAt: now() }); move(o, 'requested', c.name, body.reason);
      return specialDetail(o);
    }
  }

  // fulfilment, doctors, plans, warehouse, registrations, administration
  for (const feature of features) {
    const answer = feature(method, path, q, body, c);
    if (answer !== undefined) return answer;
  }

  throw new HttpError(404, `Mock API has no route for ${method} ${path}`);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname.replace(/^\/api(?=\/|$)/, '').replace(/\/$/, '') || '/';
  let raw = '';
  req.on('data', (d) => (raw += d));
  req.on('end', () => {
    const body = readBody(raw, req.headers['content-type'] || '');
    const send = (status, data) => {
      if (data && data.__raw) {
        res.writeHead(status, { 'Content-Type': data.type, 'Access-Control-Allow-Origin': '*' });
        return res.end(data.__raw);
      }
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' });
      res.end(data === null || data === undefined ? '' : JSON.stringify(data));
    };
    if (req.method === 'OPTIONS') return send(204, null);
    setTimeout(() => {
      try {
        const out = handle(req.method, path, url.searchParams, body, req);
        console.log(`${req.method} ${path} -> 200`);
        send(out === null ? 204 : 200, out);
      } catch (e) {
        const status = e.status || 500;
        console.log(`${req.method} ${path} -> ${status} ${e.message}`);
        send(status, { title: e.message, error: e.message, status });
      }
    }, 120);
  });
}).listen(PORT, () => {
  console.log(`Mock API on http://localhost:${PORT} (proxied as /api). Password for all users: ${PASSWORD}`);
  console.log('Users: ' + Object.keys(USERS).join(', '));
});
