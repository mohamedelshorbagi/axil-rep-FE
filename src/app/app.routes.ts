import { Routes } from '@angular/router';
import { anonymousGuard, authGuard, permissionGuard } from './core/auth/auth.guards';
import { Shell } from './core/layout/shell';
import { Login } from './features/auth/login';
import { Dashboard, Forbidden, NotFound, Placeholder } from './features/pages/pages';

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
        component: Placeholder,
        canActivate: [permissionGuard],
        data: { permission: 'users.manage', titleKey: 'menu.users' },
      },
      {
        path: 'admin/roles',
        component: Placeholder,
        canActivate: [permissionGuard],
        data: { permission: 'roles.manage', titleKey: 'menu.roles' },
      },
      {
        path: 'admin/modules',
        component: Placeholder,
        canActivate: [permissionGuard],
        data: { permission: 'modules.manage', titleKey: 'menu.modules' },
      },
      {
        path: 'admin/audit',
        component: Placeholder,
        canActivate: [permissionGuard],
        data: { permission: 'audit.view', titleKey: 'menu.audit' },
      },
      { path: '**', component: NotFound },
    ],
  },
];
