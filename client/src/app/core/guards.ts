import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { RoleType } from './models';

/**
 * Mirrors `server/src/auth/guard/jwt-auth.guard.ts`: the route is reachable
 * only with a stored (decoded, not yet verified) access token. Anonymous users
 * are sent to /login carrying the intended URL back as `returnUrl`.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.loggedIn() ? true : loginRedirect(router, state.url);
};

/**
 * Mirrors `RolesGuard` + `@HasRoles`: authenticated AND the principal holds at
 * least one of `roles`. Unlike the server, the client cannot re-read the JWT
 * per route, so a wrong-role user lands back on the post list instead of 403.
 */
export const roleGuard =
  (...roles: RoleType[]): CanActivateFn =>
  (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.loggedIn()) {
      return loginRedirect(router, state.url);
    }
    return auth.hasAnyRole(roles) ? true : router.createUrlTree(['/']);
  };

function loginRedirect(router: Router, url: string) {
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: url } });
}
