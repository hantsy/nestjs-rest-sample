import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { USER_PRINCIPAL, authResponse, makeToken } from './fixtures';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  /**
   * Logs in through AuthService (which is what stores the pair); the service is
   * created lazily on the first interceptor run, after any seeded storage.
   */
  function login(): AuthService {
    const auth = TestBed.inject(AuthService);
    const pending = firstValueFrom(auth.login('hantsy', 'pw'));
    httpMock.expectOne('/auth/login').flush(authResponse(USER_PRINCIPAL));
    void pending;
    return auth;
  }

  // The refresh/replay chain runs through several promise hops; a macrotask tick
  // drains all pending microtasks before the next expectOne.
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('leaves anonymous requests without an Authorization header', async () => {
    const pending = firstValueFrom(http.get('/posts'));
    const req = httpMock.expectOne('/posts');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
    await pending;
  });

  it('does not attach the Authorization header to /auth/ calls even with a stored token', async () => {
    localStorage.setItem('client.auth.access_token', makeToken(USER_PRINCIPAL));
    const pending = firstValueFrom(http.post('/auth/refresh', { refresh_token: 'x' }));
    const req = httpMock.expectOne('/auth/refresh');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ access_token: 'a.b.c', refresh_token: 'r' });
    await pending;
  });

  it('attaches the Bearer token to API requests once logged in', async () => {
    const auth = login();
    const token = auth.accessToken();
    expect(token).toBeTruthy();

    const pending = firstValueFrom(http.get('/profile'));
    const req = httpMock.expectOne('/profile');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    req.flush({ id: '1', username: 'hantsy', email: 'e', roles: ['USER'] });
    await pending;
  });

  it('retries a 401 request exactly once after a silent token refresh', async () => {
    const auth = login();
    const staleToken = auth.accessToken();

    const pending = firstValueFrom(http.get('/profile'));

    // First attempt: Bearer stale, fails 401.
    const first = httpMock.expectOne('/profile');
    expect(first.request.headers.get('Authorization')).toBe(`Bearer ${staleToken}`);
    first.flush({ message: 'jwt expired' }, { status: 401, statusText: 'Unauthorized' });

    // Interceptor calls POST /auth/refresh with the stored refresh token.
    await settle();
    const refresh = httpMock.expectOne('/auth/refresh');
    expect(refresh.request.body).toEqual({ refresh_token: 'refresh.1' });
    refresh.flush(authResponse(USER_PRINCIPAL, '2'));

    // Replay: same URL, new token, succeeds.
    await settle();
    const replay = httpMock.expectOne('/profile');
    expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${auth.accessToken()}`);
    expect(replay.request.headers.get('Authorization')).not.toBe(`Bearer ${staleToken}`);
    replay.flush({ id: '1', username: 'hantsy', email: 'e', roles: ['USER'] });

    const profile = (await pending) as { username: string };
    expect(profile.username).toBe('hantsy');
  });

  it('propagates the 401 and logs out when the refresh also fails', async () => {
    const auth = login();

    const pending = firstValueFrom(http.get('/profile'));
    httpMock
      .expectOne('/profile')
      .flush({ message: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await settle();
    httpMock
      .expectOne('/auth/refresh')
      .flush({ message: 'invalid refresh' }, { status: 401, statusText: 'Unauthorized' });

    await expect(pending).rejects.toBeTruthy();
    expect(auth.loggedIn()).toBe(false);
    // The failed refresh must not trigger further replay attempts.
    expect(httpMock.match('/profile').length).toBe(0);
  });

  it('never refreshes on non-401 failures', async () => {
    login();

    const pending = firstValueFrom(http.get('/profile'));
    httpMock
      .expectOne('/profile')
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });

    await expect(pending).rejects.toBeTruthy();
    await settle();
    expect(httpMock.match('/auth/refresh').length).toBe(0);
  });

  it('still surfaces login 401s untouched (no refresh loop)', async () => {
    const pending = firstValueFrom(http.post('/auth/login', { username: 'x', password: 'y' }));
    httpMock
      .expectOne('/auth/login')
      .flush({ message: 'no match' }, { status: 401, statusText: 'Unauthorized' });
    await expect(pending).rejects.toBeTruthy();
    expect(TestBed.inject(AuthService).loggedIn()).toBe(false);
  });
});
