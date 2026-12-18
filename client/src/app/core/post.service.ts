import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Comment, Post, PostContent } from './models';

/**
 * Wraps the seven `/posts` endpoints of `server/src/post/post.controller.ts`.
 * Create endpoints answer 201 with an empty body and the new id inside the
 * `Location` header, so those calls observe the full response and hand the id
 * back to the caller. Update/delete answer 204 with no body at all.
 */
@Injectable({ providedIn: 'root' })
export class PostService {
  private readonly http = inject(HttpClient);

  /** GET /posts?q=&skip=&limit= — keyword matches the title server-side. */
  list(keyword = '', skip = 0, limit = 10): Observable<Post[]> {
    let params = new HttpParams().set('skip', skip).set('limit', limit);
    if (keyword) {
      params = params.set('q', keyword);
    }
    return this.http.get<Post[]>('/posts', { params });
  }

  get(id: string): Observable<Post> {
    return this.http.get<Post>(`/posts/${id}`);
  }

  /** POST /posts — requires USER or ADMIN; emits the server-assigned id. */
  create(data: PostContent): Observable<string> {
    return this.http
      .post<null>('/posts', data, { observe: 'response' })
      .pipe(map((res) => idFromLocation(res, '/posts/')));
  }

  /** PUT /posts/:id — requires USER or ADMIN; 204 on success, 404 if absent. */
  update(id: string, data: PostContent): Observable<void> {
    return this.http.put<void>(`/posts/${id}`, data);
  }

  /** DELETE /posts/:id — requires ADMIN; 403 for a plain USER. */
  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/posts/${id}`);
  }

  commentsOf(id: string): Observable<Comment[]> {
    return this.http.get<Comment[]>(`/posts/${id}/comments`);
  }

  /**
   * POST /posts/:id/comments — note the server annotates this handler with
   * `@HasRoles(USER)` only, so an ADMIN-only account gets 403 here; the UI
   * gates the form on the USER role accordingly. Emits the comment id from the
   * Location header.
   */
  addComment(id: string, content: string): Observable<string> {
    return this.http
      .post<null>(`/posts/${id}/comments`, { content }, { observe: 'response' })
      .pipe(map((res) => idFromLocation(res, `/posts/${id}/comments/`)));
  }
}

function idFromLocation(res: HttpResponse<null>, prefix: string): string {
  const location = res.headers.get('Location') ?? '';
  return location.startsWith(prefix) ? location.slice(prefix.length) : location;
}
