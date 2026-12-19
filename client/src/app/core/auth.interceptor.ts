import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Attaches `Authorization: Bearer <access token>` to every API call and, on a
 * 401, silently refreshes the pair once and replays the original request.
 * The replayed call bypasses this interceptor's error handler, so a request is
 * retried at most once; a failed refresh logs the user out (see AuthService).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const isAuthEndpoint = req.url.startsWith('/auth/');
  const token = isAuthEndpoint ? null : auth.accessToken();

  if (!token) {
    // Anonymous call (post list, login, refresh) — nothing to attach or retry.
    return next(req);
  }

  const attach = (t: string) => req.clone({ setHeaders: { Authorization: `Bearer ${t}` } });

  return next(attach(token)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return from(auth.refresh()).pipe(
        switchMap(() => next(attach(auth.accessToken() ?? ''))),
        catchError((refreshError) => throwError(() => refreshError)),
      );
    }),
  );
};
