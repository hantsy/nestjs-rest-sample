import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_PRINCIPAL, USER_PRINCIPAL, authResponse, makeToken } from './fixtures';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.clear();
  });

  /** Lazily creates the service so tests can seed localStorage before its field initializers run. */
  function svc(): AuthService {
    return TestBed.inject(AuthService);
  }

  /** Drives a successful login; after this the service holds a token pair. */
  function loginAs(
    controller: HttpTestingController,
    principal: typeof USER_PRINCIPAL,
  ): AuthService {
    const service = svc();
    const pending = firstValueFrom(service.login(principal.upn, 'password'));
    controller.expectOne('/auth/login').flush(authResponse(principal));
    void pending;
    return service;
  }

  it('starts anonymous when no token is stored', () => {
    const service = svc();
    expect(service.loggedIn()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(service.roles()).toEqual([]);
    expect(service.username()).toBe('');
  });

  it('restores the principal from a token persisted in localStorage', () => {
    localStorage.setItem('client.auth.access_token', makeToken(USER_PRINCIPAL));
    const service = svc();
    expect(service.loggedIn()).toBe(true);
    expect(service.username()).toBe('hantsy');
    expect(service.roles()).toEqual(['USER']);
    expect(service.currentUser()?.sub).toBe(USER_PRINCIPAL.sub);
  });

  it('ignores a corrupt stored token instead of throwing', () => {
    localStorage.setItem('client.auth.access_token', 'not-a-jwt');
    expect(svc().loggedIn()).toBe(false);
  });

  it('login posts credentials, decodes the access token, and persists both tokens', async () => {
    const controller = TestBed.inject(HttpTestingController);
    const service = svc();
    const pending = firstValueFrom(service.login('hantsy', 'password'));
    const req = controller.expectOne('/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'hantsy', password: 'password' });
    req.flush(authResponse(USER_PRINCIPAL));

    const response = await pending;
    expect(response.access_token).toBeTruthy();
    expect(service.loggedIn()).toBe(true);
    expect(service.username()).toBe('hantsy');
    expect(service.roles()).toEqual(['USER']);
    expect(localStorage.getItem('client.auth.access_token')).toBe(response.access_token);
    expect(localStorage.getItem('client.auth.refresh_token')).toBe(response.refresh_token);
  });

  it('refresh exchanges the stored refresh token once even for concurrent callers', async () => {
    const controller = TestBed.inject(HttpTestingController);
    const service = loginAs(controller, USER_PRINCIPAL);

    const first = service.refresh();
    const second = service.refresh();
    const req = controller.expectOne('/auth/refresh');
    expect(req.request.body).toEqual({ refresh_token: 'refresh.1' });
    req.flush(authResponse(USER_PRINCIPAL, '2'));

    await Promise.all([first, second]);
    expect(service.accessToken()).toContain('.sig-2');
    expect(localStorage.getItem('client.auth.refresh_token')).toBe('refresh.2');
  });

  it('a failed refresh logs the user out and clears storage', async () => {
    const controller = TestBed.inject(HttpTestingController);
    const service = loginAs(controller, USER_PRINCIPAL);

    const pending = service.refresh();
    controller
      .expectOne('/auth/refresh')
      .flush(
        { message: 'Invalid or expired refresh token' },
        { status: 401, statusText: 'Unauthorized' },
      );

    await expect(pending).rejects.toBeTruthy();
    expect(service.loggedIn()).toBe(false);
    expect(service.accessToken()).toBeNull();
    expect(localStorage.getItem('client.auth.access_token')).toBeNull();
    expect(localStorage.getItem('client.auth.refresh_token')).toBeNull();
  });

  it('refresh without a stored refresh token rejects immediately', async () => {
    await expect(svc().refresh()).rejects.toThrow(/refresh token/i);
  });

  it('hasAnyRole mirrors the server RolesGuard some()+includes() check', () => {
    localStorage.setItem('client.auth.access_token', makeToken(ADMIN_PRINCIPAL));
    const service = svc();
    expect(service.hasAnyRole(['USER', 'ADMIN'])).toBe(true);
    expect(service.hasAnyRole(['ADMIN'])).toBe(true);
    // Matches @HasRoles(USER) on POST /posts/:id/comments: ADMIN-only is rejected.
    expect(service.hasAnyRole(['USER'])).toBe(false);
    expect(service.hasAnyRole([])).toBe(true);
  });

  it('logout clears signals and storage', () => {
    const controller = TestBed.inject(HttpTestingController);
    const service = loginAs(controller, USER_PRINCIPAL);
    expect(service.loggedIn()).toBe(true);

    service.logout();
    expect(service.loggedIn()).toBe(false);
    expect(service.accessToken()).toBeNull();
    expect(localStorage.getItem('client.auth.access_token')).toBeNull();
    expect(localStorage.getItem('client.auth.refresh_token')).toBeNull();
  });
});
