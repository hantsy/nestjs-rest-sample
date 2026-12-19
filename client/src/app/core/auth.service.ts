import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { AuthResponse, JwtPayload, RoleType } from './models';

const ACCESS_TOKEN_KEY = 'client.auth.access_token';
const REFRESH_TOKEN_KEY = 'client.auth.refresh_token';

/**
 * Base64url-decodes the claims section of a JWT without a library.
 * Never trusts the payload as an authorization source — the server re-checks
 * every request; this is UI state only (nav links, guards, form gating).
 */
function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof claims.sub !== 'string' || typeof claims.upn !== 'string') {
      return null;
    }
    return {
      upn: claims.upn,
      sub: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      roles: Array.isArray(claims.roles) ? (claims.roles as RoleType[]) : [],
    };
  } catch {
    return null;
  }
}

/**
 * Owns the access/refresh token pair returned by the server
 * (`server/src/auth/auth.service.ts` emits both as `{access_token, refresh_token}`).
 * Tokens persist in localStorage across reloads; a stale access token is
 * silently renewed by `refresh()`, which the `authInterceptor` uses to retry a
 * failed request once.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _accessToken = signal<string | null>(readStorage(ACCESS_TOKEN_KEY));
  private readonly _refreshToken = signal<string | null>(readStorage(REFRESH_TOKEN_KEY));
  private readonly _currentUser = signal<JwtPayload | null>(
    decodeJwtPayload(this._accessToken() ?? ''),
  );

  /** In-flight `POST /auth/refresh` so concurrent 401s trigger exactly one refresh. */
  private refreshInFlight: Promise<void> | null = null;

  readonly currentUser = this._currentUser.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly loggedIn = computed(() => this._currentUser() !== null);
  readonly roles = computed(() => this._currentUser()?.roles ?? []);
  readonly username = computed(() => this._currentUser()?.upn ?? '');

  login(username: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/auth/login', { username, password })
      .pipe(tap((tokens) => this.applyTokens(tokens)));
  }

  /**
   * Exchanges the stored refresh token for a new pair. Concurrent callers
   * share one request; a failed refresh logs the user out so guards and the
   * interceptor stop attaching a dead token.
   */
  refresh(): Promise<void> {
    if (!this.refreshInFlight) {
      const refreshToken = this._refreshToken();
      if (!refreshToken) {
        return Promise.reject(new Error('No refresh token available'));
      }
      this.refreshInFlight = firstValueFrom(
        this.http.post<AuthResponse>('/auth/refresh', { refresh_token: refreshToken }),
      )
        .then((tokens) => this.applyTokens(tokens))
        .catch((error: unknown) => {
          // The refresh token is dead (or the server refused it): drop the pair
          // so guards and the interceptor stop pretending we are signed in.
          this.applyTokens(null);
          throw error;
        })
        .finally(() => {
          this.refreshInFlight = null;
        });
    }
    return this.refreshInFlight;
  }

  logout(): void {
    this.applyTokens(null);
  }

  hasAnyRole(roles: RoleType[]): boolean {
    if (roles.length === 0) {
      return this.loggedIn();
    }
    return this.roles().some((r) => roles.includes(r));
  }

  private applyTokens(tokens: AuthResponse | null): void {
    const access = tokens?.access_token ?? null;
    const refresh = tokens?.refresh_token ?? null;
    this._accessToken.set(access);
    this._refreshToken.set(refresh);
    this._currentUser.set(access ? decodeJwtPayload(access) : null);
    writeStorage(ACCESS_TOKEN_KEY, access);
    writeStorage(REFRESH_TOKEN_KEY, refresh);
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Storage disabled (private mode) — the session still works in memory.
  }
}
