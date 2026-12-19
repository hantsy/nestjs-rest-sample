# NestJS Prisma Sample (server-prisma)

A NestJS REST API demonstrating the same blog domain as [`../server`](../server)
(MongoDB/Mongoose), implemented with **NestJS 12**, **Prisma 7**, and
**PostgreSQL**. It is a feature-parity variant: the 13-endpoint API surface,
JWT auth flow, and role semantics are identical; only the persistence layer (and
the few things that hang off it) differ.

## Tech Stack

- [NestJS](https://nestjs.com/) — Progressive Node.js framework
- [Prisma](https://www.prisma.io/) — Type-safe ORM for PostgreSQL
- [Passport + JWT](https://docs.nestjs.com/security/authentication) — access +
  refresh token authentication with role-based authorization
- [Swagger](https://swagger.io/) — API documentation at `/api`
- [Zod](https://zod.dev/) — DTO validation via `StandardSchemaValidationPipe`

## Differences to ../server (MongoDB variant)

| Topic                   | MongoDB (`server/`)                                    | Prisma (`server-prisma/`)                                                                                                            |
| ----------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Password hashing        | Mongoose `pre('save')` hook + `comparePassword` method | Explicit `bcrypt.hash(pw, 12)` in `UserService.register`, `bcrypt.compare` in `AuthService.validateUser` — Prisma has no model hooks |
| Roles                   | `RoleType` string enum in `shared/enum`                | Prisma's generated `Role` enum from `prisma/schema.prisma`                                                                           |
| Invalid id paths        | `ParseObjectIdPipe` (`INVALID_OBJECT_ID`, 400)         | `ParseUuidPipe` (`INVALID_UUID_ID`, 400) — ids are UUID strings, there is no ObjectId analogue                                       |
| Ids in responses        | Mongo ObjectId hex                                     | UUID v4                                                                                                                              |
| Async style             | RxJS Observables                                       | async/await promises                                                                                                                 |
| Comment on missing post | created unconditionally                                | rejected 404 (NOT NULL FK requires the post to exist)                                                                                |
| Post delete             | comments left behind                                   | comments deleted first (RESTRICT FK)                                                                                                 |

## Getting Started

```bash
# Install dependencies (Prisma engine postinstall scripts are pre-approved
# in package.json#allowScripts)
npm install

# Generate the Prisma client (required before build/test/typecheck)
npx prisma generate

# Start PostgreSQL (from the repository root docker-compose.yml)
docker compose up -d postgres

# Apply migrations
npx prisma migrate deploy   # or: npx prisma migrate dev

# Seed sample data (optional; the app also seeds itself when SEED_DATABASE=true)
npx prisma db seed

# Start the development server
npm run start:dev
```

Visit `http://localhost:3000/api` for the Swagger UI.

## API Endpoints

Identical surface to [`../server`](../server):

| Method | Endpoint              | Auth       | Description                                                |
| ------ | --------------------- | ---------- | ---------------------------------------------------------- |
| GET    | `/`                   | public     | Hello world                                                |
| POST   | `/register`           | public     | Register (201 + Location, 409 on duplicate username/email) |
| POST   | `/auth/login`         | public     | Login, returns access + refresh tokens (200)               |
| POST   | `/auth/refresh`       | public     | New token pair from a refresh token (200)                  |
| GET    | `/profile`            | JWT        | Current user principal                                     |
| GET    | `/users/:id`          | public     | User by id (`?withPosts=true` includes authored posts)     |
| GET    | `/posts`              | public     | List posts (`?q=`, `?skip=`, `?limit=`)                    |
| GET    | `/posts/:id`          | public     | Single post with comments                                  |
| POST   | `/posts`              | USER/ADMIN | Create post (201 + Location)                               |
| PUT    | `/posts/:id`          | USER/ADMIN | Update post (204)                                          |
| DELETE | `/posts/:id`          | ADMIN      | Delete post (204)                                          |
| GET    | `/posts/:id/comments` | public     | List comments of a post                                    |
| POST   | `/posts/:id/comments` | USER       | Add comment (201 + Location)                               |

## Environment Variables

Validated by the Zod schema in `src/config/validation.ts` (see `.env.example`):
`DATABASE_URL`, `JWT_SECRET_KEY`, `JWT_EXPIRES_IN`, `JWT_REFRESH_SECRET_KEY`,
`JWT_REFRESH_EXPIRES_IN`, `SENDGRID_API_KEY` (optional: `SENDGRID_FROM`,
`SEED_DATABASE`).

## Running Tests

```bash
# Unit tests (Prisma client must have been generated once)
npm test

# E2E tests — expects PostgreSQL on localhost:5433 (docker compose up -d postgres),
# migrations applied; the suites wipe and reseed via SEED_DATABASE=true
npx prisma migrate deploy
npm run test:e2e
```

## Docker

The project `Dockerfile` builds the app in a `npm ci --ignore-scripts` build
stage plus an explicit `npx prisma generate` step (the generated client is not
committed). The production stage installs with `npm ci --omit=dev` **without**
`--ignore-scripts`, so `@prisma/engines`' postinstall bakes the schema-engine
binary into the image and the Kubernetes `prisma-migrate` initContainer can run
`npm run migrate:deploy` with no runtime downloads (see the root README
"Kubernetes").
