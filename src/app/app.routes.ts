import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { anonymousGuard, authGuard, permissionGuard, roleGuard } from './core/auth/auth.guards';
import { AuthService } from './core/auth/auth.service';
import { AppConfigService } from './core/config/app-config.service';
import { Shell } from './core/layout/shell/shell';
import { Login } from './features/auth/login/login';
import { Dashboard, Forbidden, NotFound } from './features/pages/pages';

/** A medical rep's home is their day, not the dashboard. */
const repHome = () => {
  const auth = inject(AuthService);
  const rep = auth.hasRole('medical_rep') && auth.hasPermission('field.rep') && inject(AppConfigService).moduleEnabled('visits');
  return rep ? inject(Router).createUrlTree(['/rep/today']) : true;
};

/** A district manager's home is the district dashboard, not the generic one. */
const districtHome = () => {
  const auth = inject(AuthService);
  return auth.hasRole('district_manager') && auth.hasPermission('district.view') ? inject(Router).createUrlTree(['/district']) : true;
};

export const routes: Routes = [
  // public: a pharmacy applies and checks the answer without signing in
  { path: 'register', loadComponent: () => import('./features/registrations/register/register').then((m) => m.Register) },
  { path: 'login', component: Login, canActivate: [anonymousGuard] },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: Dashboard, canActivate: [repHome, districtHome] },
      { path: 'forbidden', component: Forbidden },
      {
        path: 'admin/users',
        loadComponent: () => import('./features/admin/users/users').then((m) => m.AdminUsers),
        canActivate: [permissionGuard],
        data: { permission: 'users.manage' },
      },
      {
        path: 'admin/roles',
        loadComponent: () => import('./features/admin/roles/roles').then((m) => m.AdminRoles),
        canActivate: [permissionGuard],
        data: { permission: 'roles.manage' },
      },
      {
        path: 'admin/modules',
        loadComponent: () => import('./features/admin/modules/modules').then((m) => m.AdminModules),
        canActivate: [permissionGuard],
        data: { permission: 'modules.manage' },
      },
      {
        path: 'admin/audit',
        loadComponent: () => import('./features/admin/audit/audit').then((m) => m.AdminAudit),
        canActivate: [permissionGuard],
        data: { permission: 'audit.view' },
      },
      {
        path: 'admin/pricing',
        loadComponent: () => import('./features/admin/pricing-rules/pricing-rules').then((m) => m.AdminPricingRules),
        canActivate: [permissionGuard],
        data: { permission: 'pricing.manage' },
      },
      {
        path: 'admin/master-data',
        loadComponent: () => import('./features/admin/master-data/master-data').then((m) => m.AdminMasterData),
        canActivate: [permissionGuard],
        data: { permission: 'master_data.manage' },
      },
      {
        path: 'catalog/products',
        loadComponent: () => import('./features/catalog/products/products').then((m) => m.Products),
        canActivate: [permissionGuard],
        data: { anyPermission: ['catalog.manage', 'catalog.availability'] },
      },
      {
        path: 'registrations',
        loadComponent: () => import('./features/registrations/registrations/registrations').then((m) => m.Registrations),
        canActivate: [permissionGuard],
        data: { permission: 'registrations.review' },
      },
      {
        path: 'shop',
        loadComponent: () => import('./features/shop/shop/shop').then((m) => m.Shop),
        canActivate: [roleGuard],
        data: { role: 'pharmacy' },
      },
      {
        path: 'my-orders',
        loadComponent: () => import('./features/orders/my-orders/my-orders').then((m) => m.MyOrders),
        canActivate: [roleGuard],
        data: { role: 'pharmacy' },
      },
      {
        path: 'desk',
        loadComponent: () => import('./features/orders/order-desk/order-desk').then((m) => m.OrderDesk),
        canActivate: [permissionGuard],
        data: { permission: 'orders.desk' },
      },
      {
        path: 'special-discounts',
        loadComponent: () => import('./features/orders/special-discounts/special-discounts').then((m) => m.SpecialDiscounts),
        canActivate: [permissionGuard],
        data: { permission: 'orders.special_discount.decide' },
      },
      {
        path: 'warehouse/stock',
        loadComponent: () => import('./features/warehouse/stock/stock').then((m) => m.Stock),
        canActivate: [permissionGuard],
        data: { anyPermission: ['inventory.view', 'inventory.manage'] },
      },
      {
        path: 'warehouse/movements',
        loadComponent: () => import('./features/warehouse/movements/movements').then((m) => m.StockMovements),
        canActivate: [permissionGuard],
        data: { anyPermission: ['inventory.view', 'inventory.manage'] },
      },
      {
        path: 'warehouse/orders',
        loadComponent: () => import('./features/warehouse/fulfilment/fulfilment').then((m) => m.Fulfilment),
        canActivate: [permissionGuard],
        data: { permission: 'fulfilment.manage' },
      },
      {
        path: 'doctors',
        loadComponent: () => import('./features/doctors/doctors/doctors').then((m) => m.Doctors),
        canActivate: [permissionGuard],
        data: { anyPermission: ['doctors.view', 'doctors.manage'] },
      },
      {
        path: 'doctors/territories',
        loadComponent: () => import('./features/doctors/territories/territories').then((m) => m.Territories),
        canActivate: [permissionGuard],
        data: { permission: 'doctors.manage' },
      },
      {
        path: 'master-data/suggestions',
        loadComponent: () => import('./features/suggestions/suggestions/suggestions').then((m) => m.Suggestions),
        canActivate: [permissionGuard],
        data: { permission: 'master_data.review' },
      },
      {
        path: 'forecast',
        loadComponent: () => import('./features/forecast/forecast/forecast').then((m) => m.Forecast),
        canActivate: [permissionGuard],
        data: { anyPermission: ['forecast.view', 'forecast.manage'] },
      },
      {
        path: 'employee-sales',
        loadComponent: () => import('./features/forecast/employee-sales/employee-sales').then((m) => m.EmployeeSales),
        canActivate: [permissionGuard],
        data: { permission: 'employee_sales.manage' },
      },
      {
        path: 'my-returns',
        loadComponent: () => import('./features/returns/my-returns/my-returns').then((m) => m.MyReturns),
        canActivate: [roleGuard],
        data: { role: 'pharmacy' },
      },
      {
        path: 'desk/returns',
        loadComponent: () => import('./features/returns/returns-desk/returns-desk').then((m) => m.ReturnsDesk),
        canActivate: [permissionGuard],
        data: { permission: 'orders.desk' },
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports/reports').then((m) => m.Reports),
        canActivate: [permissionGuard],
        data: { permission: 'reports.view' },
      },
      {
        path: 'offers',
        loadComponent: () => import('./features/offers/offers/offers').then((m) => m.Offers),
        canActivate: [permissionGuard],
        data: { permission: 'offers.manage' },
      },
      {
        path: 'my-points',
        loadComponent: () => import('./features/offers/my-points/my-points').then((m) => m.MyPoints),
        canActivate: [roleGuard],
        data: { role: 'pharmacy' },
      },
      {
        path: 'pharmacy-stock',
        loadComponent: () => import('./features/pharmacy-stock/pharmacy-stock/pharmacy-stock').then((m) => m.PharmacyStock),
        canActivate: [permissionGuard],
        data: { anyPermission: ['pharmacy_stock.record', 'pharmacy_stock.view'] },
      },
      {
        path: 'marketing',
        loadComponent: () => import('./features/marketing/marketing-requests/marketing-requests').then((m) => m.MarketingRequests),
        canActivate: [permissionGuard],
        data: { anyPermission: ['marketing.request', 'marketing.manage'] },
      },
      {
        path: 'roi',
        loadComponent: () => import('./features/marketing/roi/roi').then((m) => m.Roi),
        canActivate: [permissionGuard],
        data: { permission: 'marketing.manage' },
      },
      {
        path: 'targets',
        loadComponent: () => import('./features/targets/targets/targets').then((m) => m.Targets),
        canActivate: [permissionGuard],
        data: { anyPermission: ['targets.view', 'targets.manage'] },
      },
      {
        path: 'expenses',
        loadComponent: () => import('./features/targets/expenses-approval/expenses-approval').then((m) => m.ExpensesApproval),
        canActivate: [permissionGuard],
        data: { permission: 'expenses.approve' },
      },
      {
        path: 'plans',
        loadComponent: () => import('./features/plans/plans/plans').then((m) => m.Plans),
        canActivate: [permissionGuard],
        data: { permission: 'plans.review' },
      },
      {
        path: 'plans/:id',
        loadComponent: () => import('./features/plans/plan-review/plan-review').then((m) => m.PlanReview),
        canActivate: [permissionGuard],
        data: { permission: 'plans.review' },
      },
      {
        path: 'district',
        loadComponent: () => import('./features/district/dashboard/dashboard').then((m) => m.DistrictHome),
        canActivate: [permissionGuard],
        data: { permission: 'district.view' },
      },
      {
        path: 'approvals',
        loadComponent: () => import('./features/district/approvals/approvals').then((m) => m.Approvals),
        canActivate: [permissionGuard],
        data: { anyPermission: ['plans.review', 'expenses.approve', 'marketing.manage', 'samples.manage', 'joint_visits.manage'] },
      },
      {
        path: 'joint-visits',
        loadComponent: () => import('./features/district/joint-visits/joint-visits').then((m) => m.JointVisits),
        canActivate: [permissionGuard],
        data: { permission: 'joint_visits.manage' },
      },
      {
        path: 'pharmacies',
        loadComponent: () => import('./features/district/nearby-pharmacies/nearby-pharmacies').then((m) => m.NearbyPharmacies),
        canActivate: [permissionGuard],
        data: { permission: 'pharmacies.view' },
      },
      {
        path: 'samples/allocation',
        loadComponent: () => import('./features/samples/allocation/allocation').then((m) => m.SampleAllocation),
        canActivate: [permissionGuard],
        data: { permission: 'samples.manage' },
      },
      {
        path: 'samples/requests',
        loadComponent: () => import('./features/samples/requests/requests').then((m) => m.SampleRequests),
        canActivate: [permissionGuard],
        data: { permission: 'samples.manage' },
      },
      {
        path: 'samples/report',
        loadComponent: () => import('./features/samples/report/report').then((m) => m.SamplesReportPage),
        canActivate: [permissionGuard],
        data: { permission: 'samples.manage' },
      },
      { path: 'notifications', loadComponent: () => import('./features/notifications/inbox/inbox').then((m) => m.Inbox) },
      {
        path: 'notifications/sms',
        loadComponent: () => import('./features/notifications/sms-report/sms-report').then((m) => m.SmsReport),
        canActivate: [permissionGuard],
        data: { permission: 'sms.view' },
      },
      {
        path: 'sales-areas',
        loadComponent: () => import('./features/sales-areas/sales-areas/sales-areas').then((m) => m.SalesAreas),
        canActivate: [permissionGuard],
        data: { permission: 'sales_areas.manage' },
      },
      {
        path: 'check-ins',
        loadComponent: () => import('./features/check-ins/check-ins/check-ins').then((m) => m.CheckIns),
        canActivate: [permissionGuard],
        data: { permission: 'deliveries.view' },
      },
      {
        path: 'visits',
        loadComponent: () => import('./features/visits/visits/visits').then((m) => m.Visits),
        canActivate: [permissionGuard],
        data: { anyPermission: ['field.manage', 'field.rep'] },
      },
      // the medical rep's own screens
      {
        path: 'rep/today',
        loadComponent: () => import('./features/rep/today/today').then((m) => m.RepToday),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/check-in',
        loadComponent: () => import('./features/rep/check-in/check-in').then((m) => m.RepCheckIn),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/visits',
        loadComponent: () => import('./features/rep/my-visits/my-visits').then((m) => m.RepVisits),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/visits/:id',
        loadComponent: () => import('./features/rep/visit/visit').then((m) => m.RepVisitScreen),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/plan',
        loadComponent: () => import('./features/rep/my-plan/my-plan').then((m) => m.RepPlan),
        canActivate: [permissionGuard],
        data: { permission: 'plans.edit' },
      },
      {
        path: 'rep/doctors',
        loadComponent: () => import('./features/rep/my-doctors/my-doctors').then((m) => m.RepDoctors),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/doctors/:id',
        loadComponent: () => import('./features/rep/doctor-profile/doctor-profile').then((m) => m.RepDoctorProfile),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/samples',
        loadComponent: () => import('./features/rep/samples-bag/samples-bag').then((m) => m.RepSamples),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      {
        path: 'rep/expenses',
        loadComponent: () => import('./features/rep/my-expenses/my-expenses').then((m) => m.RepExpenses),
        canActivate: [permissionGuard],
        data: { permission: 'expenses.submit' },
      },
      {
        path: 'rep/products',
        loadComponent: () => import('./features/rep/rep-products/rep-products').then((m) => m.RepProducts),
        canActivate: [permissionGuard],
        data: { permission: 'field.rep' },
      },
      { path: 'decks', redirectTo: 'presentations' },
      {
        path: 'presentations',
        loadComponent: () => import('./features/decks/decks/decks').then((m) => m.Decks),
        canActivate: [permissionGuard],
        data: { permission: 'decks.manage' },
      },
      { path: '**', component: NotFound },
    ],
  },
];
