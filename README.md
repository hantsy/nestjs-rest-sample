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
- Comprehensive tests built with Jest, `jest-mock-extended`, `ts-mockito`, `@golevelup/ts-jest`, etc.
- GitHub Actions workflows for continuous testing, coverage reporting, Docker image builds, and more

## Documentation

- [Getting Started](./docs/guide.md)
- [Connecting to MongoDB](./docs/mongo.md)
- [Securing APIs with JWT](./docs/auth.md)
- [Handling Model Relationships](./docs/model.md)
- [Externalizing Configuration](./docs/config.md)
- [User Registration](./docs/user.md)
- [Testing NestJS Applications](./docs/testing.md)

## Project Layout

The repository contains three fully independent npm projects (no workspaces):

- `server/` — the NestJS + MongoDB/Mongoose REST API described in this guide
- `server-prisma/` — a feature-parity variant using Prisma + PostgreSQL
- `client/` — an Angular SPA that consumes either backend

Repository-wide tooling (husky, commitlint, prettier, docs) lives at the root.

## Build & Run

### server (MongoDB)

Make sure you have Node.js and npm installed, then run the following commands in the project directory to install dependencies:

```bash
npm install
```

Start the application:

```bash
# development
npm run start

# watch mode
npm run start:dev

# production
npm run start:prod
```

Run tests:

```bash
# unit tests
npm run test

# end-to-end tests
npm run test:e2e

# coverage report
npm run test:cov
```

The API reads `MONGODB_URI`, `JWT_SECRET_KEY`, `JWT_REFRESH_SECRET_KEY`, and
`SENDGRID_API_KEY` from the environment or a local `server/.env` file
(`@nestjs/config` loads it automatically). Start MongoDB first if you do not
have one:

```bash
# from the repository root
docker compose up -d mongodb
```

### server-prisma (PostgreSQL)

Same API surface, different persistence. See
[`server-prisma/README.md`](./server-prisma/README.md) for details; the short
version, from `server-prisma/`:

```bash
npm install

# generate the Prisma client (required before build/test)
npx prisma generate

# start PostgreSQL (from the repository root: host port 5433)
docker compose up -d postgres

# copy the defaults into a local .env (DATABASE_URL points at localhost:5433)
cp .env.example .env

# apply the schema, then run the API
npx prisma migrate deploy
npm run start:dev
```

Tests: `npm run test` (unit) and `npm run test:e2e` (expects PostgreSQL on
localhost:5433 with migrations applied).

### client (Angular)

From `client/`:

```bash
npm install

# dev server on http://localhost:4200; proxy.conf.js forwards /auth, /posts,
# /users, /register, /profile to http://localhost:3000 — works against either
# backend, but only one at a time can own port 3000
npm start

# production build -> dist/client/browser
npm run build

# unit tests (vitest)
npm test
```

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
