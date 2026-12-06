import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Sends anonymous visitors to /login and remembers where they wanted to go. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Route data: `permission` (one code) or `anyPermission` (a list). A signed-in user without it goes to /forbidden. */
export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const one = route.data['permission'] as string | undefined;
  const any = route.data['anyPermission'] as string[] | undefined;
  const allowed = one ? auth.hasPermission(one) : any ? auth.hasAnyPermission(any) : true;
  return allowed ? true : router.createUrlTree(['/forbidden']);
};

/** Route data: `role`. For screens that belong to one kind of account, such as the pharmacy shop. */
export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const role = route.data['role'] as string | undefined;
  return !role || auth.hasRole(role) ? true : router.createUrlTree(['/forbidden']);
};

/** The login page itself: a signed-in user is sent to the dashboard. */
export const anonymousGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/dashboard']) : true;
};
