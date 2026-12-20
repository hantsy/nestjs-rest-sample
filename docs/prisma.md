# Switch to Prisma and Postgres

!!! note "Version note"
    Unlike the earlier chapters written for NestJS 7, this chapter walks through
    the modernized **`server-prisma/`** application built on **NestJS 12**,
    **Prisma 7**, **PostgreSQL**, **Zod 4**, and **Vitest**.

In the previous chapters, we built a RESTful API backed by MongoDB and Mongoose, secured it with JWT authentication, externalized configuration, added user registration, and covered it with tests.

While MongoDB works well for document-oriented workloads, many real-world applications rely on a relational database such as PostgreSQL. In this post, we will walk step by step through porting the API to **Prisma** and **PostgreSQL** and modernizing the surrounding stack:

- Setting up Prisma 7 with PostgreSQL and the `@prisma/adapter-pg` driver adapter
- Modeling `User`, `Post`, and `Comment` relations in `schema.prisma`
- Implementing `PrismaModule`, `PrismaService`, `PostService`, and `UserService`
- Replacing RxJS `Observable` chains with `async`/`await`
- Replacing DTO validation and config validation with **Standard Schema** and **Zod**
- Migrating tests from **Jest** to **Vitest**
- Reviewing the new repository layout (`server/`, `server-prisma/`, and the Angular `client/`)

## Introduction to Prisma

[Prisma](https://www.prisma.io/) is a modern, type-safe ORM for Node.js and TypeScript. Instead of defining runtime classes or Mongoose schemas by hand and hoping your TypeScript interfaces stay in sync, Prisma uses a single declarative schema file (`prisma/schema.prisma`) as the source of truth:

- **Prisma Schema** defines your tables, columns, enums, and relations in a readable DSL.
- **Prisma Client** is generated directly from that schema, giving you end-to-end TypeScript types for queries, filters, includes, and enums such as `Role`.
- **Prisma Migrate** generates and tracks SQL migrations under `prisma/migrations/` so schema changes stay reproducible across local development, CI, and Kubernetes.

If you are coming from the Java/Spring ecosystem, think of Prisma as a lightweight, code-generated alternative to JPA/Hibernate combined with Flyway-style schema migrations — without runtime proxies, lazy-loading surprises, or entity annotations scattered across domain classes.

In **Prisma 7**, there are two important changes to keep in mind:

1. Database connection configuration and the seed command live in `prisma.config.ts` rather than inside `schema.prisma` or `package.json#prisma`.
2. `PrismaClient` uses a driver adapter (`@prisma/adapter-pg` with `pg` for PostgreSQL) instead of bundling a connection engine directly.

## Prerequisites and Setup

Start PostgreSQL using the root `docker-compose.yml` (mapped to host port `5433` to avoid colliding with a local Postgres install):

```bash
docker compose up -d postgres
```

Install the Prisma and PostgreSQL dependencies inside `server-prisma/`:

```bash
cd server-prisma
npm install @prisma/client @prisma/adapter-pg pg dotenv zod bcrypt
npm install -D prisma tsx
```

Configure `server-prisma/.env` (copied from `.env.example`):

```env
DATABASE_URL=postgresql://postgres:password@localhost:5433/nestjs_prisma_sample?schema=public
```

!!! info "npm install scripts"
    Prisma's engine downloads and `bcrypt` rely on install-time scripts. With
    npm 12, `package.json#allowScripts` explicitly allows the pinned versions
    of `@prisma/client`, `prisma`, `@prisma/engines`, and `bcrypt`. Remember to
    update those exact version keys whenever you upgrade Prisma.

Next, configure `prisma.config.ts` so the Prisma CLI knows where to find your schema, migrations, seed script, and `DATABASE_URL`:

```typescript
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
```

!!! tip "DATABASE_URL during codegen"
    Because `prisma.config.ts` calls `env('DATABASE_URL')` when loaded,
    `DATABASE_URL` must be set even when running `npx prisma generate` (which
    does not connect to the database).

## Defining the Schema: User, Post, and Comment

In `prisma/schema.prisma`, define the `prisma-client` generator (outputting to the gitignored `./generated/prisma` directory), the `Role` enum, and the three models: `User`, `Post`, and `Comment`.

```prisma
generator client {
  provider = "prisma-client"
  output   = "./generated/prisma"
}

datasource db {
  provider = "postgresql"
  // url moved to prisma.config.ts
}

enum Role {
  USER
  ADMIN
}

model User {
  id              String    @id @default(uuid())
  username        String    @unique
  email           String    @unique
  password        String
  firstName       String?   @map("first_name")
  lastName        String?   @map("last_name")
  roles           Role[]    @default([USER])
  posts           Post[]    @relation("PostCreatedBy")
  updatedPosts    Post[]    @relation("PostUpdatedBy")
  comments        Comment[] @relation("CommentCreatedBy")
  updatedComments Comment[] @relation("CommentUpdatedBy")
  createdAt       DateTime  @default(now()) @map("created_at")
  updatedAt       DateTime  @updatedAt @map("updated_at")

  @@map("users")
}

model Post {
  id          String    @id @default(uuid())
  title       String
  content     String?
  createdBy   User?     @relation("PostCreatedBy", fields: [createdById], references: [id])
  createdById String?   @map("created_by")
  updatedBy   User?     @relation("PostUpdatedBy", fields: [updatedById], references: [id])
  updatedById String?   @map("updated_by")
  comments    Comment[]
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")

  @@map("posts")
}

model Comment {
  id          String   @id @default(uuid())
  content     String
  post        Post     @relation(fields: [postId], references: [id])
  postId      String   @map("post_id")
  createdBy   User?    @relation("CommentCreatedBy", fields: [createdById], references: [id])
  createdById String?  @map("created_by")
  updatedBy   User?    @relation("CommentUpdatedBy", fields: [updatedById], references: [id])
  updatedById String?  @map("updated_by")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("comments")
}
```

A few details worth highlighting compared to the MongoDB models:

- **UUIDs instead of ObjectIds:** `@id @default(uuid())` generates UUID v4 strings. Route parameters are validated by `ParseUuidPipe` (throwing `INVALID_UUID_ID`) instead of `ParseObjectIdPipe`.
- **Named relations for auditing:** Because both `createdBy` and `updatedBy` point to `User`, Prisma requires named relations (`"PostCreatedBy"`, `"PostUpdatedBy"`, `"CommentCreatedBy"`, `"CommentUpdatedBy"`) to disambiguate the foreign keys.
- **Snake-case column mapping:** `@map(...)` and `@@map(...)` keep SQL table and column names idiomatic in PostgreSQL while exposing camelCase properties in TypeScript.
- **Generated `Role` enum:** Instead of maintaining a separate `RoleType` enum, the application imports `Role` directly from `prisma/generated/prisma/client.js`.

Generate the client and apply migrations:

```bash
npx prisma generate
npx prisma migrate deploy
```

!!! warning "Run prisma generate first"
    `prisma/generated/` is gitignored, and both the build and tests import
    `PrismaClient`, `User`, and `Role` from it. Always run
    `npx prisma generate` before building, typechecking, or running tests.

## Creating PrismaModule and PrismaService

Wrap `PrismaClient` in an injectable NestJS service so it connects on module initialization and disconnects gracefully on shutdown.

Create `src/prisma/prisma.service.ts`:

```typescript
import 'dotenv/config';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../../prisma/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL!,
    });
    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

Expose it globally via `src/prisma/prisma.module.ts`:

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

Because `PrismaModule` is decorated with `@Global()`, import it once in `AppModule` and every feature module (`PostModule`, `UserModule`, etc.) can inject `PrismaService` directly — replacing the custom `DatabaseModule` and `@Inject(POST_MODEL)` / `@Inject(USER_MODEL)` tokens from the Mongoose implementation.

Also make sure `app.enableShutdownHooks()` is called in `src/main.ts` so `onModuleDestroy()` runs when the process terminates.

## Validating IDs with ParseUuidPipe

In the MongoDB version, route IDs are validated by `ParseObjectIdPipe`. For PostgreSQL UUIDs, create `src/shared/pipe/parse-uuid.pipe.ts`:

```typescript
import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ParseUuidPipe implements PipeTransform<string, string> {
  transform(value: string, _metadata: ArgumentMetadata): string {
    if (!UUID_PATTERN.test(value)) {
      throw new BadRequestException(`${value} is not a valid uuid`, {
        errorCode: 'INVALID_UUID_ID',
      });
    }
    return value;
  }
}
```

## Replacing RxJS Observables with async/await

In the earlier Mongoose chapters, service methods wrapped Promises in RxJS `from(...)` and composed error handling with operators like `mergeMap` and `throwIfEmpty`:

```typescript
// server/src/post/post.service.ts (MongoDB + RxJS)
findById(id: string): Observable<Post> {
  return from(this.postModel.findOne({ _id: id }).exec()).pipe(
    mergeMap((p) => (p ? of(p) : EMPTY)),
    throwIfEmpty(
      () =>
        new NotFoundException(`post:${id} was not found`, {
          errorCode: 'POST_NOT_FOUND',
        }),
    ),
  );
}
```

For database CRUD operations, each call resolves to a single value rather than a stream. In `server-prisma/`, every Prisma call returns a native `Promise`, so switching to `async`/`await` makes the code shorter, flatter, and far easier to read and debug:

```typescript
// server-prisma/src/post/post.service.ts (Prisma + async/await)
async findById(id: string) {
  const post = await this.prisma.post.findUnique({
    where: { id },
    include: {
      createdBy: {
        select: { id: true, username: true, email: true },
      },
      comments: {
        include: {
          createdBy: {
            select: { id: true, username: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!post) {
    throw new NotFoundException(`post:${id} was not found`, {
      errorCode: 'POST_NOT_FOUND',
    });
  }

  return post;
}
```

Notice we also pass `userId` and `user` explicitly from the controller (via `@CurrentUser()`) instead of making `PostService` request-scoped (`Scope.REQUEST` with `@Inject(REQUEST)`). That keeps `PostService` a standard singleton provider, which is both faster and simpler to test.

!!! info "SendGrid still uses an Observable"
    `SendgridService.send()` in `server-prisma/` keeps returning an
    `Observable`, so `UserService.register()` awaits it using RxJS's
    `lastValueFrom(...)` inside a `try`/`catch` block.

## Implementing Post, Comment, and PostService

With `PrismaService` ready, implement `src/post/post.service.ts` covering CRUD operations, authorship checks, pagination/search, and comments:

```typescript
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../../prisma/generated/prisma/client.js';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCommentDto } from './dto/create-comment.dto';
import type { CreatePostDto } from './dto/create-post.dto';
import type { UpdatePostDto } from './dto/update-post.dto';

@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(keyword?: string, skip = 0, limit = 10) {
    const where = keyword
      ? { title: { contains: keyword, mode: 'insensitive' as const } }
      : {};

    return this.prisma.post.findMany({
      where,
      skip,
      take: limit,
      include: {
        createdBy: {
          select: { id: true, username: true, email: true },
        },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, username: true, email: true },
        },
        comments: {
          include: {
            createdBy: {
              select: { id: true, username: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!post) {
      throw new NotFoundException(`post:${id} was not found`, {
        errorCode: 'POST_NOT_FOUND',
      });
    }

    return post;
  }

  async save(data: CreatePostDto, userId: string) {
    return this.prisma.post.create({
      data: { ...data, createdById: userId },
    });
  }

  async update(id: string, data: UpdatePostDto, user: UserPrincipal) {
    const post = await this.prisma.post.findUnique({ where: { id } });

    if (!post) {
      throw new NotFoundException(`post:${id} was not found`, {
        errorCode: 'POST_NOT_FOUND',
      });
    }

    const isAuthor = post.createdById === user.id;
    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;

    if (!isAuthor && !isAdmin) {
      throw new ForbiddenException(
        `post:${id} can only be edited by its author`,
        { errorCode: 'POST_NOT_AUTHOR' },
      );
    }

    return this.prisma.post.update({
      where: { id },
      data: { ...data, updatedById: user.id },
    });
  }

  async deleteById(id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });

    if (!post) {
      throw new NotFoundException(`post:${id} was not found`, {
        errorCode: 'POST_NOT_FOUND',
      });
    }

    await this.prisma.comment.deleteMany({ where: { postId: id } });
    return this.prisma.post.delete({ where: { id } });
  }

  async deleteAll() {
    await this.prisma.comment.deleteMany({});
    return this.prisma.post.deleteMany({});
  }

  async createCommentFor(
    postId: string,
    data: CreateCommentDto,
    userId: string,
  ) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
    });

    if (!post) {
      throw new NotFoundException(`post:${postId} was not found`, {
        errorCode: 'POST_NOT_FOUND',
      });
    }

    return this.prisma.comment.create({
      data: {
        content: data.content,
        postId,
        createdById: userId,
      },
    });
  }

  async commentsOf(postId: string) {
    return this.prisma.comment.findMany({
      where: { postId },
      include: {
        createdBy: {
          select: { id: true, username: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}
```

Key relational behaviors to notice:

- **Case-insensitive search:** `{ title: { contains: keyword, mode: 'insensitive' } }` replaces MongoDB's `$regex`.
- **Safe user projections:** `include: { createdBy: { select: { id: true, username: true, email: true } } }` prevents password hashes from ever leaking into API responses.
- **Foreign key constraints on delete:** Because `comments.post_id` uses `RESTRICT`, `deleteById` and `deleteAll` delete child comments before deleting posts.
- **Foreign key check on comment creation:** `createCommentFor` verifies the parent post exists and returns `404 POST_NOT_FOUND` instead of letting PostgreSQL fail with a foreign key constraint error.
- **Authorship enforcement:** `update` checks `post.createdById === user.id` or `Role.ADMIN`; otherwise it throws `403 POST_NOT_AUTHOR`. Seeded posts created without an author (`createdById: null`) are editable only by admins.

In `src/post/post.controller.ts`, endpoints use `ParseUuidPipe`, `@CurrentUser()`, `@HasRoles(Role.USER, Role.ADMIN)`, and Zod schemas passed straight to `@Body({ schema: ... })`.

```typescript
@Post()
@UseGuards(JwtAuthGuard, RolesGuard)
@HasRoles(Role.USER, Role.ADMIN)
@ApiBearerAuth()
@ApiCreatedResponse({ description: 'Post created.' })
@ApiUnauthorizedResponse({ description: 'Not authenticated.' })
@ApiForbiddenResponse({ description: 'Insufficient permissions.' })
async createPost(
  @Body({ schema: createPostSchema }) post: CreatePostDto,
  @CurrentUser() user: UserPrincipal,
  @Res() res: Response,
): Promise<Response> {
  const created = await this.postService.save(post, user.id);
  return res
    .location('/posts/' + created.id)
    .status(201)
    .send();
}
```

## Implementing User and UserService

In the Mongoose implementation, passwords were automatically hashed inside a `pre('save')` schema hook and verified using a document instance method (`comparePassword`). **Prisma has no model hooks or document methods**, so we hash and compare passwords explicitly using `bcrypt`:

- `UserService.register()` hashes the password with `hash(data.password, BCRYPT_SALT_ROUNDS)` (`12`).
- `AuthService.validateUser()` verifies passwords with `compare(pass, user.password)`.
- `UserDataInitializerService` and `prisma/seed.ts` also hash passwords up front before calling `createMany` / `create`.

Create `src/user/user.service.ts`:

```typescript
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { hash } from 'bcrypt';
import { lastValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../../prisma/generated/prisma/client.js';
import { SendgridService } from '../sendgrid/sendgrid.service';
import type { RegisterDto } from './dto/register.dto';
import type { User } from '../../prisma/generated/prisma/client.js';

export const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sendgridService: SendgridService,
  ) {}

  async findByUsername(username: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { username } });

    if (!user) {
      throw new NotFoundException(`user:${username} was not found`, {
        errorCode: 'USER_NOT_FOUND',
      });
    }

    return user;
  }

  async existsByUsername(username: string): Promise<boolean> {
    const count = await this.prisma.user.count({ where: { username } });
    return count > 0;
  }

  async existsByEmail(email: string): Promise<boolean> {
    const count = await this.prisma.user.count({ where: { email } });
    return count > 0;
  }

  async register(data: RegisterDto): Promise<User> {
    const user = await this.prisma.user.create({
      data: {
        ...data,
        password: await hash(data.password, BCRYPT_SALT_ROUNDS),
        roles: [Role.USER],
      },
    });

    try {
      await lastValueFrom(
        this.sendgridService.send({
          to: data.email,
          subject: 'Welcome to Nestjs Sample',
          text: `Welcome, ${data.firstName} ${data.lastName}!`,
          html: `<strong>Welcome, ${data.firstName} ${data.lastName}!</strong>`,
        }),
      );
    } catch (err: unknown) {
      this.logger.error(`sending welcome email failed: ${String(err)}`);
    }

    return user;
  }

  async findById(id: string, withPosts: boolean = false) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        posts: withPosts
          ? {
              orderBy: { createdAt: 'desc' },
              include: {
                _count: { select: { comments: true } },
              },
            }
          : false,
      },
    });

    if (!user) {
      throw new NotFoundException(`user:${id} was not found`, {
        errorCode: 'USER_NOT_FOUND',
      });
    }

    return user;
  }
}
```

And in `src/auth/auth.service.ts`, `validateUser` checks the password with `bcrypt.compare`:

```typescript
async validateUser(username: string, pass: string): Promise<UserPrincipal> {
  const user = await this.userService.findByUsername(username);
  const matched = await compare(pass, user.password);
  if (!matched) {
    throw new UnauthorizedException(`username or password is not matched`, {
      errorCode: 'INVALID_CREDENTIALS',
    });
  }

  const { id, email, roles } = user;
  return {
    id,
    username,
    email,
    roles: roles ?? [],
  };
}
```

In `src/user/register.controller.ts`, registration checks uniqueness with `existsByUsername` and `existsByEmail` (returning `409 Conflict` with `USERNAME_EXISTS` / `EMAIL_EXISTS`), creates the user, and returns `201 Created` with the `Location: /users/:id` header. `src/user/user.controller.ts` exposes `GET /users/:id?withPosts=true` using `ParseUuidPipe`.

### Seeding Data

`server-prisma/` includes two ways to populate demo data (`admin` and `hantsy`, plus three sample posts):

1. **App boot initializers** (`UserDataInitializerService` and `PostDataInitializerService`): run automatically when `SEED_DATABASE=true`, clearing comments before posts to respect the `RESTRICT` foreign key and hashing passwords up front with `hashSync('password', BCRYPT_SALT_ROUNDS)`.
2. **Standalone Prisma seed script** (`prisma/seed.ts`): invoked with `npm run prisma:seed` (or `npx prisma db seed` via `prisma.config.ts`).

## Standard Schema and Zod for API DTO & Config Validation

Earlier versions of this guide relied on `class-validator` / `class-transformer` decorators on DTO classes for request validation and separate schema libraries (such as `@hapi/joi`) for environment validation.

NestJS 12 adds first-class support for the [Standard Schema](https://standardschema.dev/) specification, and **Zod 4** implements it out of the box. That lets us use a **single validation library (Zod)** for both API request DTOs and environment configuration — with zero decorator boilerplate and inferred TypeScript types.

### 1. API Request DTO Validation with `StandardSchemaValidationPipe`

Register the global pipe in `src/main.ts`:

```typescript
import { StandardSchemaValidationPipe } from '@nestjs/common';

app.useGlobalPipes(new StandardSchemaValidationPipe());
```

Define each DTO as a Zod schema alongside its inferred type. For example, `src/post/dto/create-post.dto.ts`:

```typescript
import { z } from 'zod';

export const createPostSchema = z.object({
  title: z.string().min(1).describe('My First Post'),
  content: z.string().min(1).describe('This is the content of my first post.'),
});

export type CreatePostDto = z.infer<typeof createPostSchema>;
```

And `src/user/dto/register.dto.ts`:

```typescript
import { z } from 'zod';

export const registerSchema = z.object({
  username: z.string().min(1).describe('john_doe'),
  email: z.email().describe('john@example.com'),
  password: z
    .string()
    .min(8, 'The min length of password is 8')
    .max(20, "The password can't accept more than 20 characters")
    .describe('P@ssword123'),
  firstName: z.string().optional().describe('John'),
  lastName: z.string().optional().describe('Doe'),
});

export type RegisterDto = z.infer<typeof registerSchema>;
```

The other DTOs (`update-post.dto.ts`, `create-comment.dto.ts`, `refresh-token.dto.ts`, `login-response.dto.ts`) follow the exact same pattern.

Then pass the schema directly to `@Body({ schema: ... })` in controllers (as seen in `PostController`, `RegisterController`, and `AuthController`):

```typescript
@Post()
async register(
  @Body({ schema: registerSchema }) registerDto: RegisterDto,
  @Res() res: Response,
): Promise<Response> {
  // registerDto is already validated and typed by registerSchema
}
```

### 2. Environment Config Validation

In `src/config/validation.ts`, define the environment schema with Zod:

```typescript
import { z } from 'zod';

export const validationSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.url(),
  JWT_SECRET_KEY: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('3600s'),
  JWT_REFRESH_SECRET_KEY: z.string().min(16),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  SENDGRID_API_KEY: z.string(),
});
```

Pass it directly to `ConfigModule.forRoot()` in `src/app.module.ts`:

```typescript
ConfigModule.forRoot({
  validationSchema,
}),
```

Now both invalid request bodies and missing/malformed environment variables fail fast using the exact same Zod API (`z.url()`, `z.email()`, `z.coerce.number()`, `.min()`, `.default()`, etc.).

## Migrating Tests from Jest to Vitest

Both `server/` and `server-prisma/` have migrated from **Jest** to **Vitest** (`vitest` + `@vitest/coverage-v8`), which offers fast native ESM execution and a Jest-compatible assertion API.

### Configuration Files

Unit tests (`vitest.config.ts`):

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    root: '.',
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/*.stub.ts', 'src/main.ts'],
    },
  },
});
```

End-to-end tests (`test/vitest.e2e.config.ts`):

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    root: '.',
    include: ['test/**/*.e2e-spec.ts'],
    // Replaces Jest's `--runInBand`: E2E specs share one PostgreSQL instance.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      SEED_DATABASE: 'true',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgresql://postgres:password@localhost:5433/nestjs_prisma_sample?schema=public',
      JWT_SECRET_KEY: 'test-jwt-secret-key-for-e2e-tests',
      JWT_REFRESH_SECRET_KEY: 'test-jwt-refresh-secret-key-for-e2e',
      SENDGRID_API_KEY: 'SG.test-key-for-e2e-tests',
    },
  },
});
```

### What Changed in Spec Files

With `globals: true`, `describe`, `it`, `expect`, and `beforeEach` work just like Jest. The main changes are:

![Jest to Vitest migration comparison](./images/jest-to-vitest.png)

For example, in `src/post/post.service.spec.ts`, we mock `PrismaService` with `vi.fn()` and test the async methods with `async`/`await`:

```typescript
vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);

await expect(service.findById('1')).rejects.toThrow(NotFoundException);
```

And the `package.json` scripts become:

```json
{
  "test": "vitest run",
  "test:watch": "vitest",
  "test:cov": "vitest run --coverage --reporter=junit --outputFile=test-report.junit.xml",
  "test:debug": "vitest --inspect-brk --no-file-parallelism",
  "test:e2e": "vitest run --config test/vitest.e2e.config.ts"
}
```

## Running the Project Locally

### 1. New Repository Structure

To support both backends alongside a frontend application without mixing dependencies, the repository is now organized into **three independent npm projects** (no workspaces, no root `node_modules`):

```text
nestjs-rest-sample/
├── server/              # Original NestJS + MongoDB/Mongoose API (upgraded to NestJS 12, Zod, Vitest)
├── server-prisma/       # Feature-parity NestJS + Prisma 7 + PostgreSQL API
├── client/              # Standalone Angular 22 SPA consuming either backend
├── docker-compose.yml   # MongoDB (27017), PostgreSQL (5433), and optional app containers
├── k8s/                 # Kustomize overlays for server+client and server-prisma+client
└── docs/                # This MkDocs guide
```

- **`server/`**: Houses the original MongoDB/Mongoose backend covered in the earlier chapters, modernized to NestJS 12, Zod, Vitest, and oxlint.
- **`server-prisma/`**: Provides the exact same 13-endpoint REST API surface on Prisma 7 and PostgreSQL.
- **`client/`**: A standalone **Angular 22** SPA built with zoneless change detection, signals, `inject()`, modern control flow, Tailwind CSS 4, and Vitest (jsdom) unit tests. It covers the full API surface of either backend — authentication, registration, profile, posts, and comments.

!!! info "Node.js prerequisite"
    Use **Node.js 24 (≥ 24.15) or 26**. The Angular CLI in `client/` rejects
    Node 25, while Node 24.15+ or 26 satisfies all three projects.

### 2. Run the Backend (`server-prisma`) and Frontend (`client`)

Run each project in its own terminal. Since there are no npm workspaces, run `npm install` inside each project directory.

#### Backend: `server-prisma`

From the repository root, start PostgreSQL (host port `5433`), install dependencies, configure `.env`, generate the Prisma client, apply migrations, and start the API:

```bash
docker compose up -d postgres
cd server-prisma
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

The API listens on <http://localhost:3000>.

- To populate sample users and posts, either run `npm run prisma:seed` once, or set `SEED_DATABASE=true` in `server-prisma/.env` before starting (note that `SEED_DATABASE=true` wipes and reseeds tables on every boot).
- Run unit tests with `npm run test`, coverage with `npm run test:cov`, typechecking with `npm run typecheck`, linting with `npm run lint`, and end-to-end tests (with PostgreSQL running and migrated) with `npm run test:e2e`.

#### Frontend: `client`

Open a second terminal from the repository root:

```bash
cd client
npm install
npm start
```

The Angular dev server starts on <http://localhost:4200>. In development, `client/proxy.conf.js` forwards API requests for `/auth`, `/posts`, `/users`, `/register`, and `/profile` to `http://localhost:3000`, so no CORS setup is needed — and you can switch between `server/` and `server-prisma/` (one at a time, both on port `3000`) without changing any client code.

!!! tip "Shared SPA and API paths"
    Because paths like `/posts` and `/users/:id` serve both the API and the
    Angular router, `proxy.conf.js` dispatches on the `Accept` header: XHR/fetch
    JSON requests are proxied to port `3000`, while full-page browser loads
    (`Accept: text/html`) fall through to the Angular shell.

### 3. Navigate the Frontend and Backend

If you seeded demo data (via `npm run prisma:seed` or `SEED_DATABASE=true`), two accounts are available:

| Username | Password | Role | What you can do |
| --- | --- | --- | --- |
| `hantsy` | `password` | `USER` | Browse posts, create/edit your own posts, add comments |
| `admin` | `password` | `ADMIN` | Create/edit any post, delete posts (commenting is `USER`-only) |

#### Angular Frontend (<http://localhost:4200>)

| Route | Auth | Description |
| --- | --- | --- |
| `/` | Public | Post list with keyword search |
| `/posts/:id` | Public | Post detail and comments (`USER` can post comments) |
| `/posts/new` | `USER` or `ADMIN` | Create a new post |
| `/posts/:id/edit` | Author or `ADMIN` | Edit an existing post |
| `/users/:id` | Public | User profile and authored posts |
| `/register` | Public | Register a new `USER` account |
| `/login` | Public | Sign in and obtain JWT access + refresh tokens |
| `/profile` | Authenticated | View current authenticated user principal |

#### NestJS Backend & Swagger UI (<http://localhost:3000/api>)

Open <http://localhost:3000/api> to browse and test every endpoint interactively with Swagger UI (click **Authorize** and paste your `access_token` from `POST /auth/login` to call protected routes).

Key endpoints (identical for both `server/` and `server-prisma/`):

- `POST /register` — create a user (`201` + `Location`, `409` on duplicate username/email)
- `POST /auth/login` — return `{ access_token, refresh_token }`
- `POST /auth/refresh` — exchange a refresh token for a new token pair
- `GET /profile` — current JWT user principal
- `GET /users/:id?withPosts=true` — user details and optional authored posts
- `GET /posts?q=&skip=&limit=` and `GET /posts/:id` — list/search posts and view a post with comments
- `POST /posts`, `PUT /posts/:id`, `DELETE /posts/:id` — create, update (author or `ADMIN`), and delete (`ADMIN`) posts
- `GET /posts/:id/comments` and `POST /posts/:id/comments` (`USER` only) — list and create comments

You can also test the API directly with `curl`:

```bash
# Public post list (via Angular proxy on 4200 or directly on 3000)
curl http://localhost:3000/posts

# Through the dev proxy: JSON goes to API, text/html loads Angular
curl http://localhost:4200/posts
curl -H 'Accept: text/html' http://localhost:4200/posts/1
```
