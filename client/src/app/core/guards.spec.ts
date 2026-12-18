import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { ADMIN_PRINCIPAL, USER_PRINCIPAL, makeToken } from './fixtures';
import { authGuard, roleGuard } from './guards';

const SNAPSHOT = {} as ActivatedRouteSnapshot;

function state(url: string): RouterStateSnapshot {
  return { url } as RouterStateSnapshot;
}

describe('route guards', () => {
  beforeEach(() => {
    localStorage.clear();
    // provideRouter gives the guards a real Router to build redirect UrlTrees with.
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  /** Run a functional guard with a fake route and the given state url. */
  function runGuard(guard: typeof authGuard): boolean | UrlTree {
    let result: boolean | UrlTree | undefined;
    TestBed.runInInjectionContext(() => {
      result = guard(SNAPSHOT, state('/protected')) as boolean | UrlTree;
    });
    return result!;
  }

  describe('authGuard', () => {
    it('allows an authenticated principal', () => {
      localStorage.setItem('client.auth.access_token', makeToken(USER_PRINCIPAL));
      expect(runGuard(authGuard)).toBe(true);
    });

    it('redirects anonymous users to /login carrying returnUrl', () => {
      const result = runGuard(authGuard);
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe('/login?returnUrl=%2Fprotected');
    });
  });

  describe('roleGuard', () => {
    it('passes a USER for the create/edit role set (USER, ADMIN)', () => {
      localStorage.setItem('client.auth.access_token', makeToken(USER_PRINCIPAL));
      expect(runGuard(roleGuard('USER', 'ADMIN'))).toBe(true);
    });

    it('passes an ADMIN for the delete role set', () => {
      localStorage.setItem('client.auth.access_token', makeToken(ADMIN_PRINCIPAL));
      expect(runGuard(roleGuard('ADMIN'))).toBe(true);
    });

    it('blocks an ADMIN from a USER-only area, mirroring @HasRoles(USER) on comments', () => {
      localStorage.setItem('client.auth.access_token', makeToken(ADMIN_PRINCIPAL));
      const result = runGuard(roleGuard('USER'));
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe('/');
    });

    it('sends anonymous users to /login first, regardless of roles', () => {
      const result = runGuard(roleGuard('ADMIN'));
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe('/login?returnUrl=%2Fprotected');
    });
  });
});
