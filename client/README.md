# client — Angular front end for the NestJS sample

Standalone [Angular 22](https://angular.dev) SPA (zoneless, signals,
`inject()`, new control flow) covering the full feature surface of
[`server/`](../server): posts with keyword search + pagination, comments,
register/login with access-token + refresh-token cycle, profile and user
pages, with role-aware UI.

## Prerequisites

- Node.js `^22.22.3 || ^24.15.0 || >=26.0.0` (Angular CLI 22 engine range —
  note this **excludes Node 25**)
- The API from [`server/`](../server) on `http://localhost:3000` with a
  MongoDB reachable. With the repo-root compose stack:

  ```bash
  docker compose up -d mongodb
  cd server && npm install
  MONGODB_URI=mongodb://localhost:27017/test \
    JWT_SECRET_KEY=dev-access-secret-0123456789 \
    JWT_REFRESH_SECRET_KEY=dev-refresh-secret-0123456789 \
    SENDGRID_API_KEY=SG.not-a-real-key SEED_DATABASE=true npm run start:prod
  ```

  `SEED_DATABASE=true` seeds `hantsy / password` (USER) and `admin / password`
  (ADMIN) plus three posts.

## Run

```bash
npm install
npm start          # ng serve on http://localhost:4200
```

No CORS setup is needed in development: `proxy.conf.js` forwards `/auth`,
`/posts`, `/users`, `/register` and `/profile` to `http://localhost:3000`.
Because those paths double as SPA routes, the proxy only forwards XHR/fetch
traffic; full-page browser loads fall through to the Angular app
(`curl -H 'Accept: text/html' http://localhost:4200/posts/<id>` returns the
shell, `curl http://localhost:4200/posts` returns JSON).

## Build / test

```bash
npm run build      # production bundle to dist/ (Tailwind CSS 4 via PostCSS)
npm test           # vitest (jsdom), watch mode
npm run test:cov   # single run + v8 coverage + test-report.junit.xml (used by CI)
```

## Architecture notes

- `src/app/core/` — `AuthService` (token pair + single-flight
  `POST /auth/refresh`), `authInterceptor` (attaches `Authorization: Bearer`
  and retries a 401 exactly once after refreshing), functional `authGuard` /
  `roleGuard` mirroring the server's `JwtAuthGuard` + `RolesGuard` +
  `@HasRoles`, `PostService`/`UserService` for the 13 endpoints.
- Role gating matches the server exactly, including its quirks:
  create/edit needs `USER` or `ADMIN`, delete needs `ADMIN`, and commenting
  needs **`USER` only** — an ADMIN-only account is rejected 403 by
  `@HasRoles(USER)`, so the comment form is hidden for it.
  (The server does not check authorship on `PUT /posts/:id`; any USER/ADMIN
  can edit any post — the client mirrors that.)
- Tokens live in `localStorage` for sample convenience; a production app
  would prefer a `HttpOnly` cookie session or memory-plus-refresh design.
- The server serializes no totals for `/posts`; pagination is Prev/Next based
  on full-page detection.

## Styling

Tailwind CSS 4: `@import 'tailwindcss';` in `src/styles.css`, processed by
`@tailwindcss/postcss` via `.postcssrc.json`. No `tailwind.config.js`.
