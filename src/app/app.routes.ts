import { Routes } from '@angular/router';
import { anonymousGuard, authGuard, permissionGuard } from './core/auth/auth.guards';
import { Shell } from './core/layout/shell';
import { Login } from './features/auth/login';
import { Dashboard, Forbidden, NotFound } from './features/pages/pages';

export const routes: Routes = [
  { path: 'login', component: Login, canActivate: [anonymousGuard] },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: Dashboard },
      { path: 'forbidden', component: Forbidden },
      {
        path: 'admin/users',
        loadComponent: () => import('./features/admin/users').then((m) => m.AdminUsers),
        canActivate: [permissionGuard],
        data: { permission: 'users.manage' },
      },
      {
        path: 'admin/roles',
        loadComponent: () => import('./features/admin/roles').then((m) => m.AdminRoles),
        canActivate: [permissionGuard],
        data: { permission: 'roles.manage' },
      },
      {
        path: 'admin/modules',
        loadComponent: () => import('./features/admin/modules').then((m) => m.AdminModules),
        canActivate: [permissionGuard],
        data: { permission: 'modules.manage' },
      },
      {
        path: 'admin/audit',
        loadComponent: () => import('./features/admin/audit').then((m) => m.AdminAudit),
        canActivate: [permissionGuard],
        data: { permission: 'audit.view' },
      },
      { path: '**', component: NotFound },
    ],
  },
];
