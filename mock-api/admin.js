// Mock routes for the warehouse, registration and administration screens. Same rules as server.js:
// in-memory, plain Node, clearly fake data.
'use strict';
const { randomUUID } = require('crypto');

const now = () => new Date().toISOString();
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

module.exports = function createAdmin({ HttpError, need, page, products, lines, modules, users, permissions }) {
  const notFound = () => new HttpError(404, 'Not found');
  const find = (list, id) => list.find((x) => String(x.id) === id) || (() => { throw notFound(); })();
  const reasonRequired = (v) => { if (!String(v || '').trim()) throw new HttpError(400, 'A reason is required'); };

  // ---------- audit ----------
  const audit = [];
  let auditId = 0;
  function log(actor, action, entityType, entityId, before, after, at = now()) {
    audit.unshift({ id: ++auditId, occurredAt: at, actorUserId: actor?.id ?? null, actorName: actor?.name ?? null, action, entityType,
      entityId: entityId ?? null, beforeJson: before ? JSON.stringify(before) : null, afterJson: after ? JSON.stringify(after) : null, ip: '127.0.0.1' });
  }
  const seedActor = { id: 'u-ad1', name: 'Mock Admin' };
  log(seedActor, 'create', 'user', 'u-ts1', null, { fullName: 'Mock Tele Sales' }, ago(9));
  log(seedActor, 'update', 'pricing_rule', 'cash_discount_pct', { value: 1.5 }, { value: 2 }, ago(4));
  log(seedActor, 'update', 'product', 'p5', { availabilityOverride: 'auto' }, { availabilityOverride: 'unavailable' }, ago(1));

  // ---------- master data ----------
  const item = (id, code, nameEn, nameAr, extra = {}) => ({ id, code, nameEn, nameAr, active: true, parentId: null, kind: null, sortOrder: null, ...extra });
  const master = {
    areas: [item('a1', 'AREA-N', 'Mock North', 'شمال تجريبي'), item('a2', 'AREA-N1', 'Mock North 1', 'شمال تجريبي ١', { parentId: 'a1' }), item('a3', 'AREA-S', 'Mock South', 'جنوب تجريبي')],
    specialties: [item('s1', 'SPEC-1', 'Mock Cardiology', 'قلب تجريبي'), item('s2', 'SPEC-2', 'Mock Paediatrics', 'أطفال تجريبي')],
    classes: [item('c1', 'A', 'Class A', 'فئة أ'), item('c2', 'B', 'Class B', 'فئة ب')],
    'expense-types': [item('e1', 'TRAVEL', 'Mock travel', 'انتقالات تجريبية'), item('e2', 'MEAL', 'Mock meals', 'وجبات تجريبية')],
    'product-lines': lines,
  };

  // ---------- users, roles ----------
  const roleDef = (id, code, nameEn, nameAr, hierarchy, perms) => ({ id, code, nameEn, nameAr, hierarchy, permissions: perms });
  const roles = [
    roleDef('r1', 'admin', 'System admin', 'مسؤول النظام', 'admin', [...permissions]),
    roleDef('r2', 'sales_manager', 'Sales manager', 'مدير المبيعات', 'sales', ['orders.desk', 'orders.special_discount.decide']),
    roleDef('r3', 'tele_sales', 'Tele sales', 'مبيعات هاتفية', 'sales', ['orders.desk']),
    roleDef('r4', 'warehouse', 'Warehouse keeper', 'أمين المخزن', 'warehouse', ['inventory.view', 'inventory.manage']),
    roleDef('r5', 'pharmacy', 'Pharmacy', 'صيدلية', 'pharmacy', []),
  ];
  const staff = Object.entries(users).map(([email, u], i) => ({ id: u.id, fullName: u.name, email, phone: `0100000000${i}`, locale: 'en', isActive: true,
    mustSetPassword: false, managerId: null, lastLoginAt: ago(i), roles: [...u.roles], scopes: [{ type: 'global', ref: null }] }));
  staff.push({ id: 'u-wh1', fullName: 'Mock Warehouse Keeper', email: 'warehouse@mock.test', phone: '01000000009', locale: 'ar', isActive: false,
    mustSetPassword: true, managerId: null, lastLoginAt: null, roles: ['warehouse'], scopes: [] });
  staff.push({ id: 'u-sr1', fullName: 'Mock Sales Rep 1', email: 'sales.rep@mock.test', phone: '01000000099', locale: 'en', isActive: true,
    mustSetPassword: false, managerId: null, lastLoginAt: null, roles: ['sales_rep'], scopes: [] });

  // one person per level, so the hierarchy screen has something to show
  const person = (id, fullName, role, managerId) => ({ id, fullName, email: `${id}@mock.test`, phone: `012000${id.length}${staff.length}`, locale: 'en',
    isActive: true, mustSetPassword: false, managerId, lastLoginAt: null, roles: [role], scopes: [] });
  staff.push(person('u-bu1', 'Mock BU Manager', 'bu_manager', 'u-ad1'));
  staff.push(person('u-am1', 'Mock Area Manager', 'area_manager', 'u-bu1'));
  staff.push(person('u-sv1', 'Mock Sales Supervisor', 'sales_supervisor', 'u-sm1'));
  for (const [id, managerId] of [['u-dm1', 'u-am1'], ['u-mr1', 'u-dm1'], ['u-sm1', 'u-ad1'], ['u-ts1', 'u-sv1']]) {
    const u = staff.find((x) => x.id === id);
    if (u) u.managerId = managerId;
  }
  const PARENT_ROLE = { bu_manager: 'admin', area_manager: 'bu_manager', district_manager: 'area_manager', medical_rep: 'district_manager',
    sales_manager: 'admin', sales_supervisor: 'sales_manager', tele_sales: 'sales_supervisor', sales_rep: 'sales_supervisor' };
  const member = (u) => ({ id: u.id, fullName: u.fullName, isActive: u.isActive, roles: u.roles, managerId: u.managerId });

  const rules = [
    ['cash_discount_pct', 2, 'percent', 'Discount on cash orders'],
    ['special_discount_threshold_egp', 5000, 'egp', 'Orders from this value may ask for a special discount'],
    ['egp_per_point', 10, 'egp', 'Delivered value that earns one point'],
    ['point_value_egp', 0.1, 'egp', 'Value of one point'],
    ['points_expiry_months', 12, 'months', 'Points expire after this many months'],
  ].map(([key, value, unit, description]) => ({ key, value, unit, description, updatedAt: ago(4) }));

  // ---------- stock ----------
  const batches = [];
  const movements = [];
  let moveId = 0;
  const minLevels = {};
  function movement(batch, type, units, user, note, at = now()) {
    movements.unshift({ id: ++moveId, batchId: batch.id, batchNo: batch.batchNo, productId: batch.productId, type, units, refType: null, refId: null, userId: user, note, at });
  }
  products.forEach((p, i) => {
    minLevels[p.id] = i % 4 === 3 ? 250 : 20;
    if (!p.stock) return;
    const first = { id: `b-${p.id}-1`, productId: p.id, batchNo: `MB-${100 + i}`, expiryDate: day(i % 5 === 0 ? 45 : 400 + i * 10), units: Math.floor(p.stock / 4) };
    const second = { id: `b-${p.id}-2`, productId: p.id, batchNo: `MB-${200 + i}`, expiryDate: day(700 + i), units: p.stock - first.units };
    for (const b of [first, second]) { batches.push(b); movement(b, 'receipt', b.units, 'u-ad1', 'Opening mock stock', ago(30 - i)); }
  });
  const batchView = (b) => ({ ...b, expired: b.expiryDate < day(0) });
  const reserved = (p) => (p.stock ? Number(p.id.slice(1)) % 3 * 5 : 0);
  function level(p) {
    const onHand = batches.filter((b) => b.productId === p.id).reduce((s, b) => s + b.units, 0);
    const available = Math.max(onHand - reserved(p), 0);
    return { productId: p.id, code: p.code, nameEn: p.nameEn, nameAr: p.nameAr, onHand, reserved: Math.min(reserved(p), onHand), available,
      minUnits: minLevels[p.id] ?? null, low: minLevels[p.id] != null && available < minLevels[p.id] };
  }
  const syncStock = (productId) => { const p = products.find((x) => x.id === productId); p.stock = level(p).available; };

  // ---------- registrations ----------
  const pharmacies = [{ id: 'ph-1', systemCode: 'PH-0001', name: 'Mock Pharmacy One', phone: '01100000001', address: '1 Mock Street' }];
  const reg = (id, extra) => ({ id, pharmacyId: null, requestedCode: null, name: null, ownerName: null, phone: '', licenseNo: null, commercialRegister: null,
    taxNo: null, areaId: null, address: null, latitude: null, longitude: null, status: 'pending', reason: null, reviewedBy: null, reviewedAt: null, createdAt: now(), documents: [], ...extra });
  const registrations = [
    reg(randomUUID(), { name: 'Mock New Pharmacy', ownerName: 'Mock Owner A', phone: '01200000001', licenseNo: 'LIC-MOCK-1', commercialRegister: 'CR-MOCK-1', taxNo: 'TAX-MOCK-1',
      areaId: 'a2', address: '5 Sample Road', createdAt: ago(1), documents: [{ id: 'd1', kind: 'license', fileName: 'mock-license.txt' }] }),
    reg(randomUUID(), { requestedCode: 'PH-0001', phone: '01100000001', createdAt: ago(2) }),
    reg(randomUUID(), { name: 'Mock Rejected Pharmacy', ownerName: 'Mock Owner B', phone: '01200000002', status: 'rejected', reason: 'Mock: license unreadable',
      reviewedBy: 'u-ad1', reviewedAt: ago(3), createdAt: ago(5) }),
  ];
  function matches(r) {
    return pharmacies.map((p) => {
      const matchedOn = [];
      if (p.phone === r.phone) matchedOn.push('phone');
      if (r.requestedCode === p.systemCode) matchedOn.push('code');
      return { ...p, matchedOn };
    }).filter((p) => p.matchedOn.length);
  }
  const detail = (r) => ({ request: r, matches: matches(r), requestedPharmacy: matches(r).find((m) => m.systemCode === r.requestedCode) ?? null });
  const statusView = (r) => ({ id: r.id, status: r.status, reason: r.reason, createdAt: r.createdAt, reviewedAt: r.reviewedAt });

  /** Returns undefined when the path is not one of these routes. */
  return function handle(method, path, q, body, caller) {
    let m;
    const skipTake = (list) => page(list, q);
    const search = (q.get('search') || '').toLowerCase();

    // public registration
    if (path === '/public/registrations/areas') return master.areas.filter((a) => a.active).map(({ id, code, nameEn, nameAr }) => ({ id, code, nameEn, nameAr }));
    if (method === 'POST' && path === '/public/registrations') {
      if (!body.phone) throw new HttpError(400, 'Phone is required');
      const fields = ['phone', 'requestedCode', 'name', 'ownerName', 'licenseNo', 'commercialRegister', 'taxNo', 'areaId', 'address'];
      const r = reg(randomUUID(), Object.fromEntries(fields.filter((k) => body[k]).map((k) => [k, body[k]])));
      registrations.unshift(r);
      return statusView(r);
    }
    if (method === 'GET' && (m = /^\/public\/registrations\/([^/]+)$/.exec(path))) {
      const r = find(registrations, m[1]);
      if (r.phone !== q.get('phone')) throw notFound();
      return statusView(r);
    }

    // registration review
    if (path === '/admin/registrations') {
      need(caller, 'registrations.review');
      const list = registrations.filter((r) => (!q.get('status') || r.status === q.get('status')) && (!search || `${r.name ?? ''} ${r.phone} ${r.requestedCode ?? ''}`.toLowerCase().includes(search)));
      return skipTake(list.map((r) => ({ request: r, possibleMatch: matches(r).length > 0 })));
    }
    if ((m = /^\/admin\/registrations\/([^/]+)(?:\/(accept|reject|documents\/[^/]+))?$/.exec(path))) {
      need(caller, 'registrations.review');
      const r = find(registrations, m[1]);
      if (method === 'GET' && !m[2]) return detail(r);
      if (method === 'GET' && m[2]) return { note: 'Mock document, no real content.' };
      if (r.status !== 'pending') throw new HttpError(409, 'Already reviewed');
      Object.assign(r, { reviewedBy: caller.id, reviewedAt: now() });
      if (m[2] === 'accept') {
        let p = pharmacies.find((x) => x.id === body.pharmacyId);
        if (!p) {
          p = { id: randomUUID(), systemCode: body.newCode || `PH-${String(pharmacies.length + 1).padStart(4, '0')}`, name: r.name || 'Mock Pharmacy', phone: r.phone, address: r.address };
          pharmacies.push(p);
        }
        Object.assign(r, { status: 'approved', pharmacyId: p.id });
        log(caller, 'approve', 'registration', r.id, null, { code: p.systemCode });
        return { detail: detail(r), pharmacyId: p.id, systemCode: p.systemCode, passwordLinkSent: true };
      }
      reasonRequired(body.reason);
      Object.assign(r, { status: 'rejected', reason: body.reason });
      log(caller, 'reject', 'registration', r.id, null, { reason: body.reason });
      return { detail: detail(r), smsSent: !!body.sendSms };
    }

    // stock
    if (path.startsWith('/inventory/')) {
      need(caller, method === 'GET' ? 'inventory.view' : 'inventory.manage');
      if (path === '/inventory/stock') {
        const list = products.filter((p) => !search || `${p.code} ${p.nameEn} ${p.nameAr}`.toLowerCase().includes(search)).map(level);
        return skipTake(q.get('lowOnly') === 'true' ? list.filter((l) => l.low) : list);
      }
      if ((m = /^\/inventory\/stock\/([^/]+)\/batches$/.exec(path))) return batches.filter((b) => b.productId === m[1]).map(batchView).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      if ((m = /^\/inventory\/stock\/([^/]+)\/min-level$/.exec(path))) {
        const p = find(products, m[1]);
        minLevels[p.id] = body.minUnits;
        return level(p);
      }
      if (path === '/inventory/movements') return skipTake(movements.filter((x) => !q.get('productId') || x.productId === q.get('productId')));
      if (path === '/inventory/receive') {
        find(products, body.productId);
        const b = { id: randomUUID(), productId: body.productId, batchNo: body.batchNo, expiryDate: body.expiryDate, units: body.units };
        batches.push(b);
        movement(b, 'receipt', b.units, caller.id, body.note);
        syncStock(b.productId);
        return batchView(b);
      }
      if (path === '/inventory/count' || path === '/inventory/write-off') {
        reasonRequired(body.note);
        const b = find(batches, body.batchId);
        const delta = path === '/inventory/count' ? body.newUnits - b.units : -body.units;
        if (b.units + delta < 0) throw new HttpError(400, 'Not enough units in the batch');
        b.units += delta;
        movement(b, path === '/inventory/count' ? 'adjustment' : 'write_off', delta, caller.id, body.note);
        syncStock(b.productId);
        return batchView(b);
      }
    }

    // master data
    if (method === 'GET' && (m = /^\/master\/([a-z-]+)$/.exec(path)) && master[m[1]]) {
      need(caller);
      return master[m[1]].filter((x) => q.get('includeInactive') === 'true' || x.active);
    }
    if ((m = /^\/admin\/master\/([a-z-]+)(?:\/([^/]+))?$/.exec(path)) && master[m[1]]) {
      need(caller, 'master_data.manage');
      const list = master[m[1]];
      if (method === 'POST') {
        if (list.some((x) => x.code === body.code)) throw new HttpError(409, 'Code already used');
        const x = item(randomUUID(), body.code, body.nameEn, body.nameAr, body);
        list.push(x);
        log(caller, 'create', m[1], x.id, null, x);
        return x;
      }
      const x = find(list, m[2]);
      if (method === 'DELETE') { list.splice(list.indexOf(x), 1); log(caller, 'delete', m[1], x.id, x, null); return null; }
      const before = { ...x };
      Object.assign(x, body);
      log(caller, 'update', m[1], x.id, before, x);
      return x;
    }

    // users
    if (path === '/admin/users' && method === 'GET') {
      need(caller, 'users.manage');
      const active = q.get('active');
      return skipTake(staff.filter((u) => (active === null || String(u.isActive) === active) && (!search || `${u.fullName} ${u.email} ${u.phone}`.toLowerCase().includes(search))));
    }
    if (path === '/admin/users' && method === 'POST') {
      need(caller, 'users.manage');
      const { roleCodes = [], scopes = [], ...form } = body;
      const u = { ...form, id: randomUUID(), isActive: true, mustSetPassword: true, lastLoginAt: null, roles: roleCodes, scopes };
      staff.push(u);
      log(caller, 'create', 'user', u.id, null, { fullName: u.fullName });
      return { user: u, passwordLinkSent: true };
    }
    if ((m = /^\/admin\/users\/([^/]+)(?:\/(roles|scopes|active|password-link))?$/.exec(path))) {
      need(caller, 'users.manage');
      const u = find(staff, m[1]);
      if (m[2] === 'password-link') return null;
      if (m[2] === 'roles') u.roles = body.codes;
      else if (m[2] === 'scopes') u.scopes = body.scopes;
      else if (m[2] === 'active') u.isActive = body.enabled;
      else Object.assign(u, body);
      log(caller, 'update', 'user', u.id, null, body);
      return u;
    }

    // employee hierarchy
    if (path === '/admin/hierarchy' && method === 'GET') {
      need(caller, 'hierarchy.view');
      return staff.filter((u) => u.roles.some((r) => r === 'admin' || r in PARENT_ROLE)).map(member);
    }
    if ((m = /^\/admin\/hierarchy\/([^/]+)\/manager$/.exec(path)) && method === 'PUT') {
      need(caller, 'hierarchy.manage');
      const u = find(staff, m[1]);
      if (body.managerId) {
        const boss = find(staff, body.managerId);
        if (!boss.isActive) throw new HttpError(400, 'The manager is not active');
        if (!u.roles.some((r) => boss.roles.includes(PARENT_ROLE[r]))) throw new HttpError(400, 'This employee must report to the level directly above');
      }
      const before = { managerId: u.managerId };
      u.managerId = body.managerId || null;
      log(caller, 'user.manager', 'user', u.id, before, { managerId: u.managerId });
      return member(u);
    }

    // roles, modules, pricing, audit
    if (path === '/admin/roles') { need(caller); return roles; }
    if (path === '/admin/permissions') { need(caller, 'roles.manage'); return permissions.map((code) => ({ code, description: `Mock: ${code.replace(/[._]/g, ' ')}` })); }
    if ((m = /^\/admin\/roles\/([^/]+)\/permissions$/.exec(path))) {
      need(caller, 'roles.manage');
      const r = find(roles, m[1]);
      log(caller, 'update', 'role', r.id, { permissions: r.permissions }, { permissions: body.codes });
      r.permissions = body.codes;
      return r;
    }
    if (path === '/admin/modules') { need(caller, 'modules.manage'); return modules; }
    if ((m = /^\/admin\/modules\/([^/]+)$/.exec(path))) {
      need(caller, 'modules.manage');
      const x = modules.find((y) => y.code === decodeURIComponent(m[1]));
      if (!x) throw notFound();
      x.enabled = body.enabled;
      log(caller, 'update', 'module', x.code, null, { enabled: x.enabled });
      return null;
    }
    if (path === '/admin/pricing-rules') { need(caller, 'pricing.manage'); return rules; }
    if ((m = /^\/admin\/pricing-rules\/([^/]+)$/.exec(path))) {
      need(caller, 'pricing.manage');
      const r = rules.find((x) => x.key === decodeURIComponent(m[1]));
      if (!r) throw notFound();
      log(caller, 'update', 'pricing_rule', r.key, { value: r.value }, { value: body.value });
      Object.assign(r, { value: body.value, updatedAt: now() });
      return r;
    }
    if (path === '/admin/audit') {
      need(caller, 'audit.view');
      const [type, action, from, to] = ['entityType', 'action', 'from', 'to'].map((k) => q.get(k));
      return skipTake(audit.filter((a) => (!type || a.entityType === type) && (!action || a.action.includes(action)) && (!from || a.occurredAt >= from) && (!to || a.occurredAt < to)));
    }

    // catalog editing
    if (path === '/admin/products' && method === 'POST') {
      need(caller, 'catalog.manage');
      const p = { ...body, id: `p${products.length + 1}`, availabilityOverride: 'auto', stock: 0 };
      products.push(p);
      const { stock, ...rest } = p;
      return { ...rest, preOrder: true, availableStock: stock };
    }
    if (method === 'PUT' && (m = /^\/admin\/products\/([^/]+)$/.exec(path))) {
      need(caller, 'catalog.manage');
      const p = Object.assign(find(products, m[1]), body);
      const { stock, ...rest } = p;
      return { ...rest, preOrder: stock <= 0, availableStock: stock };
    }
    return undefined;
  };
};
