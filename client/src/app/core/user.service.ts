import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Profile, PublicUser, RegisterRequest } from './models';

/** Wraps `/profile`, `/users/:id` and `/register` from `server/src/user`. */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);

  /** GET /profile — JWT required; answers with the principal claims. */
  profile(): Observable<Profile> {
    return this.http.get<Profile>('/profile');
  }

  /** GET /users/:id[?withPosts=true] — public. */
  get(id: string, withPosts = false): Observable<PublicUser> {
    let params = new HttpParams();
    if (withPosts) {
      params = params.set('withPosts', 'true');
    }
    return this.http.get<PublicUser>(`/users/${id}`, { params });
  }

  /**
   * POST /register — 201 with Location `/users/:id` on success, 409 on clash.
   * The body carries `errorCode: 'USERNAME_EXISTS' | 'EMAIL_EXISTS'` (verified
   * live against the server). The register controller is mounted at the root,
   * not under /auth.
   */
  register(data: RegisterRequest): Observable<string> {
    return this.http.post<null>('/register', data, { observe: 'response' }).pipe(
      map((res) => {
        const location = res.headers.get('Location') ?? '';
        return location.startsWith('/users/') ? location.slice('/users/'.length) : location;
      }),
    );
  }
}
