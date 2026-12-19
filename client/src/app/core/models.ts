// Client-side mirrors of the API shapes served by `server/`.
// Field names follow the server verbatim (`_id`, `createdBy`, snake_case tokens)
// so no mapping layer is needed.

export type RoleType = 'ADMIN' | 'USER';

/** 2xx body of POST /auth/login and POST /auth/refresh. */
export interface AuthResponse {
  access_token: string;
  refresh_token: string;
}

/** Decoded claims of the access token as emitted by AuthService.login. */
export interface JwtPayload {
  /** username (upn) */
  upn: string;
  /** user id (sub) */
  sub: string;
  email: string;
  roles: RoleType[];
}

/** Body accepted by POST /register (register.dto.ts). */
export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}

/** GET /profile answers with the request principal built by JwtStrategy. */
export interface Profile {
  id: string;
  username: string;
  email: string;
  roles: RoleType[];
}

/** GET /users/:id — mongoose document serialized with virtuals (`name`, `posts`). */
export interface PublicUser {
  _id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  roles?: RoleType[];
  name?: string;
  posts?: Post[];
  createdAt?: string;
  updatedAt?: string;
}

/** GET /posts, GET /posts/:id — post.model.ts. */
export interface Post {
  _id: string;
  title: string;
  content: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Body accepted by POST /posts and PUT /posts/:id. */
export interface PostContent {
  title: string;
  content: string;
}

/** GET /posts/:id/comments — comment.model.ts, `post` field is selected out. */
export interface Comment {
  _id: string;
  content: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}
