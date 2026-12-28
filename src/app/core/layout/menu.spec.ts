import { HOME_ROUTE, MENU, menuModules, visibleMenu } from './menu';

describe('visibleMenu', () => {
  const has = (granted: string[]) => (p: string) => granted.includes(p);
  // The inbox is for every signed-in user, so it is left out of the per-permission expectations.
  const routes = (granted: string[]) => visibleMenu(MENU, has(granted)).map((i) => i.route).filter((r) => r !== '/notifications');

  it('shows only the dashboard to a user with no admin permissions', () => {
    expect(routes([])).toEqual(['/dashboard']);
  });

  it('shows each admin entry only to the holder of its permission', () => {
    expect(routes(['users.manage'])).toEqual(['/dashboard', '/admin/users']);
    expect(routes(['audit.view', 'modules.manage'])).toEqual(['/dashboard', '/admin/modules', '/admin/audit']);
  });

  it('shows pricing and master data only to their permissions', () => {
    expect(routes(['pricing.manage'])).toEqual(['/dashboard', '/admin/pricing']);
    expect(routes(['master_data.manage'])).toEqual(['/dashboard', '/admin/master-data']);
  });

  it('shows the inbox to everyone and the SMS report only to its permission', () => {
    expect(visibleMenu(MENU, () => false).map((i) => i.route)).toContain('/notifications');
    expect(routes(['sms.view'])).toEqual(['/dashboard', '/notifications/sms']);
  });

  it('shows registrations only to reviewers', () => {
    expect(routes(['registrations.review'])).toEqual(['/dashboard', '/registrations']);
    expect(routes([])).not.toContain('/registrations');
  });

  it('shows products to either catalog permission and hides it when the catalog module is off', () => {
    expect(routes(['catalog.availability'])).toEqual(['/dashboard', '/catalog/products']);
    expect(routes(['catalog.manage'])).toEqual(['/dashboard', '/catalog/products']);
    expect(visibleMenu(MENU, () => true, (m) => m !== 'catalog').map((i) => i.route)).not.toContain('/catalog/products');
  });

  it('shows the shop and my orders only to a pharmacy account and only while the orders module is on', () => {
    const shop = (role: boolean, mod = true) => visibleMenu(MENU, () => false, () => mod, (r) => role && r === 'pharmacy').map((i) => i.route).filter((r) => r !== '/notifications');
    expect(shop(true)).toEqual(['/dashboard', '/shop', '/my-orders', '/my-returns', '/my-points']);
    expect(shop(false)).toEqual(['/dashboard']);
    expect(shop(true, false)).toEqual(['/dashboard']);
    expect(routes(['catalog.manage', 'users.manage'])).not.toContain('/shop');
    expect(routes(['catalog.manage'])).not.toContain('/my-orders');
  });

  it('shows orders to prepare only to the holder of the fulfilment permission', () => {
    expect(routes(['fulfilment.manage'])).toEqual(['/dashboard', '/warehouse/orders']);
    expect(routes([])).not.toContain('/warehouse/orders');
  });

  it('shows everything to a user with every permission', () => {
    expect(routes(['users.manage', 'roles.manage', 'modules.manage', 'audit.view', 'pricing.manage', 'master_data.manage', 'catalog.manage', 'registrations.review', 'orders.desk', 'orders.special_discount.decide', 'inventory.view', 'fulfilment.manage', 'doctors.manage', 'plans.review', 'sms.view', 'sales_areas.manage', 'deliveries.view', 'master_data.review', 'forecast.view', 'employee_sales.manage', 'reports.view', 'offers.manage', 'targets.view', 'expenses.approve', 'marketing.request', 'marketing.manage', 'pharmacy_stock.record', 'pharmacy_stock.view', 'field.manage', 'decks.manage', 'field.rep', 'plans.edit', 'expenses.submit', 'district.view', 'joint_visits.manage', 'samples.manage', 'pharmacies.view', 'hierarchy.view']).length).toBe(MENU.filter((m) => !m.role && !m.anyRole && m.route !== '/notifications').length);
  });
});

describe('menuModules', () => {
  it('groups the visible screens by module in menu order and leaves the home screen out', () => {
    const perms = ['field.rep', 'plans.edit', 'expenses.submit'];
    const modules = menuModules(visibleMenu(MENU, (p) => perms.includes(p), () => true, (r) => r === 'medical_rep'));
    expect(modules.map((m) => m.group)).toEqual(['rep', 'me', 'more']);
    expect(modules[0].items.map((i) => i.route)).toEqual(['/rep/today', '/rep/plan', '/rep/doctors', '/rep/visits']);
    expect(modules.flatMap((m) => m.items).some((i) => i.route === HOME_ROUTE)).toBe(false);
    expect(modules.every((m) => !!m.icon)).toBe(true);
  });

  it('gives a user with no permissions only the overview module with the inbox', () => {
    const modules = menuModules(visibleMenu(MENU, () => false));
    expect(modules.map((m) => [m.group, m.items.map((i) => i.route)])).toEqual([['overview', ['/notifications']]]);
  });
});
