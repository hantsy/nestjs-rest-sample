# NestJS Sample

[![Build](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/build.yml/badge.svg)](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/build.yml)
[![Dockerize](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/dockerize.yml/badge.svg)](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/dockerize.yml)
[![e2e](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/e2e.yml/badge.svg)](https://github.com/hantsy/nestjs-rest-sample/actions/workflows/e2e.yml)
[![codecov](https://codecov.io/gh/hantsy/nestjs-rest-sample/branch/master/graph/badge.svg?token=MBLWAJPG13)](https://codecov.io/gh/hantsy/nestjs-rest-sample)

A sample NestJS project demonstrating RESTful APIs.

Features include:

- APIs that meet Richardson Maturity Model Level 2
- A custom Mongoose integration module (instead of `@nestjs/mongoose`)
- Passport/JWT authentication using simple text secrets
- Unit and end-to-end suites for all three projects, built with Vitest and supertest
- Linting with oxlint, formatting with Prettier, Conventional Commits enforced by commitlint
- GitHub Actions workflows for continuous testing, coverage reporting, Docker image builds, and more

## Documentation

- [Getting Started](./docs/first.md)
- [Connecting to MongoDB](./docs/mongo.md)
- [Securing APIs with JWT](./docs/auth.md)
- [Handling Model Relationships](./docs/model.md)
- [Externalizing Configuration](./docs/config.md)
- [User Registration](./docs/user.md)
- [Testing NestJS Applications](./docs/testing.md)
- [Migrating NestJS REST APIs from MongoDB to Prisma and PostgreSQL](./docs/prisma.md)

## Project Layout

The repository contains three fully independent npm projects (no workspaces):

- `server/` — the NestJS + MongoDB/Mongoose REST API described in this guide
- `server-prisma/` — a feature-parity variant using Prisma + PostgreSQL
- `client/` — an Angular SPA that consumes either backend

Repository-wide tooling (husky, commitlint, prettier, docs) lives at the root.

## Prerequisites

- **Node.js 24 (≥ 24.15) or 26.** The three projects run on different ranges:
  `server/` and `server-prisma/` are built on Node 25 in CI, while the Angular
  CLI used by `client/` declares `^22.22.3 || ^24.15.0 || >=26.0.0` and therefore
  **rejects Node 25**. Node 24.15+ or 26 satisfies all three.
- **npm 12.** Dependency install-script execution is gated by each project's
  `package.json#allowScripts` (see the Prisma note below).
- **Docker**, for MongoDB and PostgreSQL.

Each project is an independent npm package — there are **no workspaces and no
root install**. Run `npm install` inside the directory you want to work on.

## Build & Run

### server (MongoDB)

```bash
cd server
npm install
docker compose -f ../docker-compose.yml up -d mongodb   # or from the repo root
npm run start:dev
```

| Task                    | Command              |
| ----------------------- | -------------------- |
| Development             | `npm run start`      |
| Watch mode              | `npm run start:dev`  |
| Production              | `npm run start:prod` |
| Lint                    | `npm run lint`       |
| Unit tests              | `npm run test`       |
| End-to-end tests        | `npm run test:e2e`   |
| Coverage + JUnit report | `npm run test:cov`   |

Swagger UI is served at <http://localhost:3000/api>. Configuration is validated
by the Zod schema in `src/config/validation.ts`:

| Variable                 | Required | Notes                                 |
| ------------------------ | -------- | ------------------------------------- |
| `MONGODB_URI`            | yes      | e.g. `mongodb://localhost:27017/test` |
| `JWT_SECRET_KEY`         | yes      | minimum 16 characters                 |
| `JWT_REFRESH_SECRET_KEY` | yes      | minimum 16 characters                 |
| `SENDGRID_API_KEY`       | yes      | unused unless you register a user     |
| `PORT`                   | no       | defaults to `3000`                    |
| `SEED_DATABASE`          | no       | `true` seeds demo users and posts     |

Values may come from the environment or a gitignored `server/.env` file, which
`@nestjs/config` loads automatically.

### server-prisma (PostgreSQL)

The same 13-endpoint API on Prisma 7 + PostgreSQL. See
[How the two backends differ](#how-the-two-backends-differ) for what changes and
what does not.

```bash
docker compose up -d postgres      # host port 5433
cd server-prisma
npm install
cp .env.example .env               # DATABASE_URL targets localhost:5433
npx prisma generate                # REQUIRED before build, test, or typecheck
npx prisma migrate deploy
npm run start:dev
```

`npx prisma generate` is not optional: the generated client lives in
`prisma/generated/`, which is gitignored, and both the build and the test suites
import from it — including the `Role` enum.

The same commands as `server/` apply for lint and tests (`npm run lint`,
`npm run test`, `npm run test:e2e`, `npm run test:cov`), plus
`npm run typecheck`, `npm run migrate:deploy`, and the Prisma helpers
`prisma:generate`, `prisma:migrate`, `prisma:seed`. E2E expects PostgreSQL on
`localhost:5433` with migrations applied; the suite wipes and reseeds via
`SEED_DATABASE=true`.

Configuration, validated by `src/config/validation.ts`:

| Variable                 | Required | Notes                                                                              |
| ------------------------ | -------- | ---------------------------------------------------------------------------------- |
| `DATABASE_URL`           | yes      | `postgresql://postgres:password@localhost:5433/nestjs_prisma_sample?schema=public` |
| `JWT_SECRET_KEY`         | yes      | minimum 16 characters                                                              |
| `JWT_REFRESH_SECRET_KEY` | yes      | minimum 16 characters                                                              |
| `SENDGRID_API_KEY`       | yes      |                                                                                    |
| `JWT_EXPIRES_IN`         | no       | defaults to `3600s`                                                                |
| `JWT_REFRESH_EXPIRES_IN` | no       | defaults to `7d`                                                                   |
| `SENDGRID_FROM`          | no       | defaults to `no-reply@example.com`                                                 |
| `SEED_DATABASE`          | no       | `true` seeds demo users and posts                                                  |

> **`DATABASE_URL` is also needed just to run `prisma generate`.**
> `prisma.config.ts` resolves `env('DATABASE_URL')` when it loads, so a missing
> value fails the command even though generating a client touches no database.
>
> Prisma's engine downloads are install-time scripts, so they only run because
> `package.json#allowScripts` lists the `prisma` / `@prisma/client` /
> `@prisma/engines` entries. **Those keys are pinned to exact versions** — after
> bumping Prisma, update them too, or npm blocks the scripts and you get a
> confusing failure later rather than at install.

In Kubernetes the schema is applied automatically by a `prisma-migrate`
initContainer; see [Kubernetes](#kubernetes).

### client (Angular)

A standalone Angular 22 SPA (zoneless, signals, `inject()`, new control flow)
covering the whole API surface of either backend.

```bash
cd client
npm install
npm start            # ng serve on http://localhost:4200
```

Point it at whichever backend is running — both listen on `3000`, so only one at
a time. No CORS configuration is needed in development: `proxy.conf.js` forwards
`/auth`, `/posts`, `/users`, `/register` and `/profile` to
`http://localhost:3000`. Those paths double as SPA routes, so the proxy dispatches
on the `Accept` header — XHR/fetch is proxied, full-page navigations fall through
to the Angular shell:

```bash
curl http://localhost:4200/posts | head -c 80        # JSON from the API
curl -H 'Accept: text/html' http://localhost:4200/posts/1 | head -c 80   # index.html
```

| Task                       | Command            |
| -------------------------- | ------------------ |
| Production build           | `npm run build`    |
| Bundle watch               | `npm run watch`    |
| Unit tests (Vitest, jsdom) | `npm test`         |
| Coverage + JUnit report    | `npm run test:cov` |

The production bundle lands in `dist/client/browser`. Styling is Tailwind CSS 4 —
`@import 'tailwindcss';` in `src/styles.css`, processed through
`.postcssrc.json`; there is deliberately no `tailwind.config.js`.

## API surface

Identical for `server/` and `server-prisma/`; verified by diffing the two
generated OpenAPI documents.

| Method | Endpoint              | Auth               | Result                                         |
| ------ | --------------------- | ------------------ | ---------------------------------------------- |
| GET    | `/`                   | public             | Hello world                                    |
| POST   | `/register`           | public             | 201 + `Location`; 409 duplicate username/email |
| POST   | `/auth/login`         | public             | 200 with access + refresh tokens               |
| POST   | `/auth/refresh`       | public             | 200 new token pair                             |
| GET    | `/profile`            | JWT                | Current user principal                         |
| GET    | `/users/:id`          | public             | `?withPosts=true` includes authored posts      |
| GET    | `/posts`              | public             | `?q=`, `?skip=`, `?limit=`                     |
| GET    | `/posts/:id`          | public             | Post with comments                             |
| POST   | `/posts`              | `USER` or `ADMIN`  | 201 + `Location`                               |
| PUT    | `/posts/:id`          | author, or `ADMIN` | 204; 403 `POST_NOT_AUTHOR` otherwise           |
| DELETE | `/posts/:id`          | `ADMIN`            | 204, and removes the post's comments           |
| GET    | `/posts/:id/comments` | public             | List comments                                  |
| POST   | `/posts/:id/comments` | `USER`             | 201 + `Location`; 404 if the post is missing   |

Two behaviours are easy to misread and the client mirrors them deliberately:
`PUT` requires **authorship** unless the caller is an `ADMIN`, and commenting is
restricted to `USER` — an ADMIN-only account is rejected with 403, so the client
hides the comment form for it.

## How the two backends differ

Same routes, status codes and error codes; different persistence and a few
consequences of it.

| Topic                   | MongoDB (`server/`)                                           | Prisma (`server-prisma/`)                                                            |
| ----------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Identifiers             | Mongo ObjectId hex, `ParseObjectIdPipe` (`INVALID_OBJECT_ID`) | UUID v4 strings, `ParseUuidPipe` (`INVALID_UUID_ID`) — there is no ObjectId analogue |
| Password hashing        | Mongoose `pre('save')` hook + `comparePassword` method        | Explicit `bcrypt.hash(pw, 12)` / `bcrypt.compare` — Prisma has no model hooks        |
| Roles                   | `RoleType` string enum                                        | Prisma's generated `Role` enum from `prisma/schema.prisma`                           |
| Async style             | RxJS Observables                                              | `async`/`await` promises (the SendGrid service still exposes an Observable)          |
| Comment on missing post | 404, checked explicitly                                       | 404, enforced by the `NOT NULL` foreign key                                          |
| Deleting a post         | Deletes the post's comments explicitly                        | Deletes children first because the foreign key is `RESTRICT`                         |
| Extra step before build | none                                                          | `npx prisma generate` (the generated client is gitignored)                           |

## Docker Compose

The root [`docker-compose.yml`](./docker-compose.yml) wires the databases plus
optional containerised apps behind the `apps` profile:

```bash
# databases only (MongoDB on 27017, PostgreSQL on 5433)
docker compose up -d

# MongoDB backend + Angular client: http://localhost:4200 (API on 3000)
docker compose --profile apps up

# Prisma backend + Angular client instead (migrate first, see server-prisma)
API_UPSTREAM=http://server-prisma:3000 docker compose --profile apps up postgres server-prisma client
```

The `client` service serves `ng build` output through nginx, which also
reverse-proxies the API (see `client/nginx/default.conf.template`).

## Kubernetes

`k8s/` is organised as kustomize pieces plus one overlay per combination:

| Overlay                              | Backend          | Database   |
| ------------------------------------ | ---------------- | ---------- |
| `k8s/overlays/server-client/`        | `server/`        | MongoDB    |
| `k8s/overlays/server-prisma-client/` | `server-prisma/` | PostgreSQL |

Both overlays share `k8s/base/` (the Angular client edge — Deployment /
Service `client` — plus `app-secret`), and both expose their backend as a
Service named **`app`**, so the single client proxy config works for either
variant. Deploy the overlay of your choice, e.g. into a
[`kind`](https://kind.sigs.k8s.io/) cluster:

```bash
kind create cluster

# Images: the Dockerize workflow publishes these to Docker Hub; or build
# locally and load them into kind
kind load docker-image hantsy/nest-rest-sample-server:latest
kind load docker-image hantsy/nest-rest-sample-client:latest

kubectl apply -k k8s/overlays/server-client
kubectl wait --for=condition=available --timeout=120s \
  deployment/mongodb deployment/server deployment/client
kubectl port-forward svc/client 8080:80
# SPA: http://localhost:8080  |  API directly: http://localhost:8080/api/v1/posts
```

For the Prisma variant, use `kubectl apply -k k8s/overlays/server-prisma-client`
after loading `hantsy/nest-rest-sample-server-prisma:latest` as well. Migrations
are applied **automatically**: a `prisma-migrate` initContainer in the
`server-prisma` Deployment runs `npm run migrate:deploy` (the prisma CLI is a
production dependency of the image, and its schema-engine binary is baked in
at build time) after a `wait-for-postgres` initContainer confirms the database
accepts connections:

```bash
kind load docker-image hantsy/nest-rest-sample-server-prisma:latest

kubectl apply -k k8s/overlays/server-prisma-client
kubectl wait --for=condition=available --timeout=180s \
  deployment/postgres deployment/server-prisma deployment/client
kubectl port-forward svc/client 8080:80
```

Applied migrations are recorded in `_prisma_migrations`, so the initContainer
is a no-op on subsequent pods. `kubectl logs deploy/server-prisma -c
prisma-migrate` shows what ran.

`SEED_DATABASE=true` is set in `k8s/server-prisma/app-deployment.yaml`, so the
API wipes and reseeds demo users/posts on every boot (same behaviour as the
docker-compose setup).

> **Secrets**: `k8s/base/app-secret.yaml` and `k8s/postgres/postgres-secret.yaml`
> contain base64 **placeholders** only. Replace every value with real secrets
> before deploying anywhere that is not a throwaway cluster, ideally outside
> git (`kubectl create secret ... --from-literal`, sealed secrets, external
> secrets, ...).

## References

- [Official NestJS documentation](https://docs.nestjs.com/first-steps)
- [Unit testing NestJS applications with Jest](https://blog.logrocket.com/unit-testing-nestjs-applications-with-jest/)
- [ts-mockito – a TypeScript mocking library](https://github.com/NagRock/ts-mockito)
- [Clock‑in/out System Series](https://carloscaballero.io/part-2-clock-in-out-system-basic-backend/)
- [Modern full‑stack NestJS/React/TypeScript/MongoDB – Part 1](https://auth0.com/blog/modern-full-stack-development-with-nestjs-react-typescript-and-mongodb-part-1/) & [Part 2](https://auth0.com/blog/modern-full-stack-development-with-nestjs-react-typescript-and-mongodb-part-2/)
- [Jest full & partial mocks/spies of module imports](https://codewithhugo.com/jest-mock-spy-module-import/)

Helpful courses from [wanago.io](https://wanago.io/):

- [API with NestJS](https://wanago.io/courses/api-with-nestjs/)
- [TypeScript Express tutorial series](https://wanago.io/courses/typescript-express-tutorial/)
- [Node.js & TypeScript series](https://wanago.io/courses/node-js-typescript/)
- [JavaScript testing tutorial series](https://wanago.io/courses/javascript-testing-tutorial/)
