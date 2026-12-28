import type { IconName } from '../../shared/icon/icon';

/**
 * Navigation items. An item is shown only when the user holds its permission (or any of `anyPermission`);
 * items without a permission are shown to every signed-in user. Feature tasks add their own items here
 * together with the matching route, so each persona only ever sees its own menu.
 */
export type MenuGroup = 'overview' | 'rep' | 'me' | 'more' | 'pharmacy' | 'desk' | 'field' | 'warehouse' | 'catalog' | 'admin' | 'samples' | 'team';

export interface MenuItem {
  labelKey: string;
  route: string;
  icon?: IconName;
  /** Sidebar heading the item sits under. */
  group?: MenuGroup;
  permission?: string;
  anyPermission?: readonly string[];
  /** Product module this item belongs to. Hidden when the company switched the module off. */
  module?: string;
  /** Shown only to accounts with this role (the pharmacy web has no permissions: a pharmacy account is recognised by its role). */
  role?: string;
  /** Shown only to accounts with one of these roles. */
  anyRole?: readonly string[];
  /** Hidden from accounts with this role, which has a screen of its own for the same thing. */
  notRole?: string | readonly string[];
}

/** The home screen: it lists the user's modules and has no sidebar of its own. */
export const HOME_ROUTE = '/dashboard';

/**
 * A module is one menu heading (`group`) shown as a tile on the home screen. Inside a module the
 * sidebar lists only that module's screens.
 */
export interface MenuModule {
  group: MenuGroup;
  icon: IconName;
  items: MenuItem[];
}

export const MODULE_ICONS: Record<MenuGroup, IconName> = {
  overview: 'dashboard',
  rep: 'steth',
  me: 'receipt',
  more: 'grid',
  pharmacy: 'store',
  desk: 'clipboard',
  field: 'users',
  warehouse: 'truck',
  catalog: 'pill',
  admin: 'shield',
  samples: 'box',
  team: 'target',
};

export const MENU: readonly MenuItem[] = [
  // the home screen lists the modules; it is not a module itself
  { labelKey: 'menu.dashboard', route: HOME_ROUTE, icon: 'dashboard' },
  { labelKey: 'menu.districtDashboard', route: '/district', icon: 'dashboard', group: 'overview', permission: 'district.view' },
  { labelKey: 'menu.approvals', route: '/approvals', icon: 'check', group: 'overview', anyPermission: ['plans.review', 'expenses.approve', 'marketing.manage', 'samples.manage', 'joint_visits.manage'] },
  { labelKey: 'menu.notifications', route: '/notifications', icon: 'bell', group: 'overview', notRole: 'medical_rep' },
  { labelKey: 'menu.today', route: '/rep/today', icon: 'clipboard', group: 'rep', permission: 'field.rep', module: 'visits' },
  { labelKey: 'menu.myPlan', route: '/rep/plan', icon: 'history', group: 'rep', permission: 'plans.edit', module: 'weekly_plans' },
  { labelKey: 'menu.myDoctors', route: '/rep/doctors', icon: 'users', group: 'rep', permission: 'field.rep', module: 'doctors' },
  { labelKey: 'menu.myVisits', route: '/rep/visits', icon: 'check', group: 'rep', permission: 'field.rep', module: 'visits' },
  { labelKey: 'menu.myMarketing', route: '/marketing', icon: 'tag', group: 'rep', role: 'medical_rep', permission: 'marketing.request', module: 'marketing' },
  { labelKey: 'menu.mySamples', route: '/rep/samples', icon: 'box', group: 'me', permission: 'field.rep', module: 'visits' },
  { labelKey: 'menu.myExpenses', route: '/rep/expenses', icon: 'receipt', group: 'me', permission: 'expenses.submit', module: 'targets' },
  { labelKey: 'menu.notifications', route: '/notifications', icon: 'bell', group: 'me', role: 'medical_rep' },
  { labelKey: 'menu.products', route: '/rep/products', icon: 'pill', group: 'more', permission: 'field.rep', module: 'catalog' },
  { labelKey: 'menu.pharmacyStock', route: '/pharmacy-stock', icon: 'grid', group: 'more', role: 'medical_rep', permission: 'pharmacy_stock.record', module: 'visits' },
  { labelKey: 'menu.targets', route: '/targets', icon: 'dashboard', group: 'more', role: 'medical_rep', permission: 'targets.view', module: 'targets' },
  { labelKey: 'menu.shop', route: '/shop', icon: 'cart', group: 'pharmacy', role: 'pharmacy', module: 'orders' },
  { labelKey: 'menu.orders', route: '/my-orders', icon: 'history', group: 'pharmacy', role: 'pharmacy', module: 'orders' },
  { labelKey: 'menu.myReturns', route: '/my-returns', icon: 'repeat', group: 'pharmacy', role: 'pharmacy', module: 'orders' },
  { labelKey: 'menu.returnsDesk', route: '/desk/returns', icon: 'repeat', group: 'desk', permission: 'orders.desk', module: 'orders' },
  { labelKey: 'menu.myPoints', route: '/my-points', icon: 'tag', group: 'pharmacy', role: 'pharmacy', module: 'offers' },
  { labelKey: 'menu.offers', route: '/offers', icon: 'percent', group: 'desk', permission: 'offers.manage', module: 'offers' },
  { labelKey: 'menu.desk', route: '/desk', icon: 'clipboard', group: 'desk', permission: 'orders.desk', module: 'orders' },
  { labelKey: 'menu.specialDiscounts', route: '/special-discounts', icon: 'percent', group: 'desk', permission: 'orders.special_discount.decide', module: 'orders' },
  { labelKey: 'menu.salesAreas', route: '/sales-areas', icon: 'layers', group: 'desk', permission: 'sales_areas.manage' },
  { labelKey: 'menu.checkIns', route: '/check-ins', icon: 'truck', group: 'field', permission: 'deliveries.view' },
  { labelKey: 'menu.visits', route: '/visits', icon: 'history', group: 'field', anyPermission: ['field.manage', 'field.rep'], module: 'visits', notRole: 'medical_rep' },
  { labelKey: 'menu.doctors', route: '/doctors', icon: 'users', group: 'field', anyPermission: ['doctors.view', 'doctors.manage'], module: 'doctors', notRole: 'medical_rep' },
  { labelKey: 'menu.territories', route: '/doctors/territories', icon: 'grid', group: 'field', permission: 'doctors.manage', module: 'doctors' },
  { labelKey: 'menu.suggestions', route: '/master-data/suggestions', icon: 'tag', group: 'field', permission: 'master_data.review', module: 'doctors' },
  { labelKey: 'menu.forecast', route: '/forecast', icon: 'grid', group: 'field', anyPermission: ['forecast.view', 'forecast.manage'], module: 'targets' },
  { labelKey: 'menu.employeeSales', route: '/employee-sales', icon: 'receipt', group: 'field', permission: 'employee_sales.manage', module: 'targets' },
  { labelKey: 'menu.pharmacyStock', route: '/pharmacy-stock', icon: 'grid', group: 'field', anyPermission: ['pharmacy_stock.record', 'pharmacy_stock.view'], module: 'visits', notRole: 'medical_rep' },
  { labelKey: 'menu.marketing', route: '/marketing', icon: 'receipt', group: 'field', anyPermission: ['marketing.request', 'marketing.manage'], module: 'marketing', notRole: 'medical_rep' },
  { labelKey: 'menu.roi', route: '/roi', icon: 'grid', group: 'field', permission: 'marketing.manage', module: 'marketing' },
  { labelKey: 'menu.plans', route: '/plans', icon: 'clipboard', group: 'field', permission: 'plans.review', module: 'weekly_plans' },
  { labelKey: 'menu.coreRate', route: '/core-rate', icon: 'target', group: 'team', anyRole: ['district_manager', 'area_manager', 'bu_manager', 'admin'], module: 'weekly_plans' },
  { labelKey: 'menu.frequency', route: '/frequency', icon: 'steth', group: 'team', anyRole: ['district_manager', 'area_manager', 'bu_manager', 'admin'], module: 'weekly_plans' },
  // the rep's own figures sit with their other personal screens
  { labelKey: 'menu.coreRate', route: '/core-rate', icon: 'target', group: 'me', role: 'medical_rep', module: 'weekly_plans' },
  { labelKey: 'menu.frequency', route: '/frequency', icon: 'steth', group: 'me', role: 'medical_rep', module: 'weekly_plans' },
  { labelKey: 'menu.joinVisits', route: '/join-visits', icon: 'users', group: 'field', permission: 'plans.edit', anyRole: ['district_manager', 'area_manager'], module: 'weekly_plans' },
  { labelKey: 'menu.jointVisits', route: '/joint-visits', icon: 'users', group: 'field', permission: 'joint_visits.manage', module: 'visits' },
  { labelKey: 'menu.nearbyPharmacies', route: '/pharmacies', icon: 'store', group: 'field', permission: 'pharmacies.view', module: 'visits' },
  { labelKey: 'menu.sampleAllocation', route: '/samples/allocation', icon: 'box', group: 'samples', permission: 'samples.manage', module: 'visits' },
  { labelKey: 'menu.sampleRequests', route: '/samples/requests', icon: 'repeat', group: 'samples', permission: 'samples.manage', module: 'visits' },
  { labelKey: 'menu.samplesReport', route: '/samples/report', icon: 'dashboard', group: 'samples', permission: 'samples.manage', module: 'visits' },
  { labelKey: 'menu.targets', route: '/targets', icon: 'grid', group: 'team', anyPermission: ['targets.view', 'targets.manage'], module: 'targets', notRole: 'medical_rep' },
  { labelKey: 'menu.expenses', route: '/expenses', icon: 'receipt', group: 'team', permission: 'expenses.approve', module: 'targets' },
  { labelKey: 'menu.reports', route: '/reports', icon: 'dashboard', group: 'team', permission: 'reports.view', module: 'reports' },
  { labelKey: 'menu.fulfilment', route: '/warehouse/orders', icon: 'truck', group: 'warehouse', permission: 'fulfilment.manage', module: 'warehouse' },
  { labelKey: 'menu.stock', route: '/warehouse/stock', icon: 'box', group: 'warehouse', anyPermission: ['inventory.view', 'inventory.manage'], module: 'warehouse' },
  { labelKey: 'menu.stockMovements', route: '/warehouse/movements', icon: 'repeat', group: 'warehouse', anyPermission: ['inventory.view', 'inventory.manage'], module: 'warehouse' },
  { labelKey: 'menu.decks', route: '/presentations', icon: 'layers', group: 'catalog', permission: 'decks.manage', module: 'decks' },
  { labelKey: 'menu.products', route: '/catalog/products', icon: 'pill', group: 'catalog', anyPermission: ['catalog.manage', 'catalog.availability'], module: 'catalog' },
  { labelKey: 'menu.registrations', route: '/registrations', icon: 'store', group: 'desk', permission: 'registrations.review' },
  { labelKey: 'menu.users', route: '/admin/users', icon: 'users', group: 'admin', permission: 'users.manage' },
  { labelKey: 'menu.hierarchy', route: '/admin/hierarchy', icon: 'layers', group: 'admin', permission: 'hierarchy.view' },
  { labelKey: 'menu.roles', route: '/admin/roles', icon: 'shield', group: 'admin', permission: 'roles.manage' },
  { labelKey: 'menu.modules', route: '/admin/modules', icon: 'grid', group: 'admin', permission: 'modules.manage' },
  { labelKey: 'menu.pricing', route: '/admin/pricing', icon: 'tag', group: 'admin', permission: 'pricing.manage' },
  { labelKey: 'menu.master', route: '/admin/master-data', icon: 'layers', group: 'admin', permission: 'master_data.manage' },
  { labelKey: 'menu.smsReport', route: '/notifications/sms', icon: 'message', group: 'admin', permission: 'sms.view' },
  { labelKey: 'menu.audit', route: '/admin/audit', icon: 'receipt', group: 'admin', permission: 'audit.view' },
];

export function visibleMenu(
  items: readonly MenuItem[],
  has: (permission: string) => boolean,
  moduleEnabled: (code: string) => boolean = () => true,
  hasRole: (role: string) => boolean = () => false,
): MenuItem[] {
  return items.filter(
    (i) =>
      (!i.module || moduleEnabled(i.module)) &&
      (!i.role || hasRole(i.role)) &&
      (!i.anyRole || i.anyRole.some(hasRole)) &&
      (!i.notRole || ![i.notRole].flat().some(hasRole)) &&
      (i.permission ? has(i.permission) : i.anyPermission ? i.anyPermission.some(has) : true),
  );
}

/** The visible items as modules, in the order each module's first item appears. The home screen is left out. */
export function menuModules(items: readonly MenuItem[]): MenuModule[] {
  const byGroup = new Map<MenuGroup, MenuItem[]>();
  for (const item of items) {
    if (item.route === HOME_ROUTE) continue;
    const group = item.group ?? 'overview';
    byGroup.set(group, [...(byGroup.get(group) ?? []), item]);
  }
  return [...byGroup].map(([group, list]) => ({ group, icon: MODULE_ICONS[group], items: list }));
}
