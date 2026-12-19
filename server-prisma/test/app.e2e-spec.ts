import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { of } from 'rxjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { SendgridService } from '../src/sendgrid/sendgrid.service';

describe('API endpoints testing (e2e)', () => {
  let app: INestApplication;
  let sendgridMock: { send: ReturnType<typeof vi.fn> };

  beforeAll(async () => {
    // Registration sends a welcome email. Without this override the suite would
    // hit the real SendGrid API with the dummy key from vitest.e2e.config.ts.
    sendgridMock = { send: vi.fn().mockReturnValue(of([{}, {}] as any)) };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SendgridService)
      .useValue(sendgridMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.enableShutdownHooks();

    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('/ (GET)', () => {
    it('returns the hello world greeting', async () => {
      const res = await request(app.getHttpServer()).get('/');
      expect(res.status).toBe(200);
      expect(res.text).toBe('Hello World!');
    });
  });

  describe('/register a new user', () => {
    it('if username is existed', async () => {
      const res = await request(app.getHttpServer()).post('/register').send({
        username: 'hantsy',
        password: 'password',
        email: 'hantsy@test.com',
        firstName: 'Hantsy',
        lastName: 'Bai',
      });
      expect(res.status).toBe(409);
    });

    it('if email is existed', async () => {
      const res = await request(app.getHttpServer()).post('/register').send({
        username: 'hantsy1',
        password: 'password',
        email: 'hantsy@example.com',
        firstName: 'Hantsy',
        lastName: 'Bai',
      });
      expect(res.status).toBe(409);
    });

    it('successed', async () => {
      const res = await request(app.getHttpServer()).post('/register').send({
        username: 'hantsy1',
        password: 'password',
        email: 'hantsy@gmail.com',
        firstName: 'Hantsy',
        lastName: 'Bai',
      });
      expect(res.status).toBe(201);
      expect(res.get('Location')).toMatch(/^\/users\/[0-9a-f-]+$/);
      // Proves the override is load-bearing and the welcome mail is attempted.
      expect(sendgridMock.send).toHaveBeenCalledTimes(1);
    });
  });

  describe('if user is not logged in', () => {
    it('/posts (GET)', async () => {
      const res = await request(app.getHttpServer()).get('/posts').send();
      expect(res.status).toBe(200);
      expect(res.body.length).toEqual(3);
    });

    it('/posts (GET) if none existing should return 404', async () => {
      const res = await request(app.getHttpServer()).get(
        '/posts/' + randomUUID(),
      );
      expect(res.status).toBe(404);
    });

    it('/posts (GET) if invalid id should return 400', async () => {
      const res = await request(app.getHttpServer()).get('/posts/invalidid');
      expect(res.status).toBe(400);
    });

    it('/posts (POST) should return 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/posts')
        .send({ title: 'test title', content: 'test content' });
      expect(res.status).toBe(401);
    });

    it('/posts (PUT) should return 401', async () => {
      const res = await request(app.getHttpServer())
        .put('/posts/' + randomUUID())
        .send({ title: 'test title', content: 'test content' });
      expect(res.status).toBe(401);
    });

    it('/posts (DELETE) should return 401', async () => {
      const res = await request(app.getHttpServer())
        .delete('/posts/' + randomUUID())
        .send();
      expect(res.status).toBe(401);
    });

    it('/profile (GET) should return 401', async () => {
      const res = await request(app.getHttpServer()).get('/profile');
      expect(res.status).toBe(401);
    });

    it('/auth/refresh (POST) with a garbage token should return 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: 'not-a-jwt' });
      expect(res.status).toBe(401);
    });
  });

  describe('/auth/login (POST)', () => {
    it('with a wrong password should return 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'hantsy', password: 'wrongpassword' });
      expect(res.status).toBe(401);
    });

    it('with an unknown username should return 404', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'nosuchuser', password: 'password' });
      expect(res.status).toBe(404);
    });
  });

  describe('if user is logged in as (USER)', () => {
    let jwttoken: string;
    let refreshtoken: string;
    let userId: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'hantsy', password: 'password' });

      expect(res.status).toBe(200);
      jwttoken = res.body.access_token;
      refreshtoken = res.body.refresh_token;
      expect(jwttoken).toBeTruthy();
      expect(refreshtoken).toBeTruthy();

      const profile = await request(app.getHttpServer())
        .get('/profile')
        .set('Authorization', 'Bearer ' + jwttoken);
      expect(profile.status).toBe(200);
      expect(profile.body.username).toBe('hantsy');
      expect(profile.body.roles).toEqual(['USER']);
      userId = profile.body.id;
    });

    it('/profile (GET) returns the principal', async () => {
      const res = await request(app.getHttpServer())
        .get('/profile')
        .set('Authorization', 'Bearer ' + jwttoken);
      expect(res.status).toBe(200);
    });

    it('/auth/refresh (POST) returns a usable token pair', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refresh_token: refreshtoken });
      expect(res.status).toBe(200);
      expect(res.body.access_token).toBeTruthy();

      const profile = await request(app.getHttpServer())
        .get('/profile')
        .set('Authorization', 'Bearer ' + res.body.access_token);
      expect(profile.status).toBe(200);
      expect(profile.body.username).toBe('hantsy');
    });

    it('/users/:id (GET) returns the user', async () => {
      const res = await request(app.getHttpServer()).get('/users/' + userId);
      expect(res.status).toBe(200);
      expect(res.body.username).toBe('hantsy');
      expect(res.body.password).not.toBe('password');
    });

    it('/users/:id (GET) if invalid id should return 400', async () => {
      const res = await request(app.getHttpServer()).get('/users/invalidid');
      expect(res.status).toBe(400);
    });

    it('/users/:id (GET) if none existing should return 404', async () => {
      const res = await request(app.getHttpServer()).get(
        '/users/' + randomUUID(),
      );
      expect(res.status).toBe(404);
    });

    it('/posts (POST) with empty body should return 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({});
      expect(res.status).toBe(400);
    });

    it('/posts (PUT) if none existing should return 404', async () => {
      const res = await request(app.getHttpServer())
        .put('/posts/' + randomUUID())
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ title: 'test title', content: 'test content' });
      expect(res.status).toBe(404);
    });

    it('/posts (DELETE) if none existing should return 403', async () => {
      const res = await request(app.getHttpServer())
        .delete('/posts/' + randomUUID())
        .set('Authorization', 'Bearer ' + jwttoken)
        .send();
      expect(res.status).toBe(403);
    });

    it('/posts crud flow', async () => {
      // create a post
      const res = await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ title: 'test title', content: 'test content' });
      expect(res.status).toBe(201);
      const saveduri = res.get('Location') as string;

      // get the saved post
      const resget = await request(app.getHttpServer()).get(saveduri);
      expect(resget.status).toBe(200);
      expect(resget.body.title).toBe('test title');
      expect(resget.body.content).toBe('test content');
      expect(resget.body.createdAt).toBeDefined();
      expect(resget.body.createdById).toBe(userId);

      // update the post
      const updateres = await request(app.getHttpServer())
        .put(saveduri)
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ title: 'updated title', content: 'updated content' });
      expect(updateres.status).toBe(204);

      // verify the updated post
      const updatedres = await request(app.getHttpServer()).get(saveduri);
      expect(updatedres.status).toBe(200);
      expect(updatedres.body.title).toBe('updated title');
      expect(updatedres.body.content).toBe('updated content');
      expect(updatedres.body.updatedAt).toBeDefined();

      // create a comment
      const commentres = await request(app.getHttpServer())
        .post(saveduri + '/comments')
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ content: 'test content' });
      expect(commentres.status).toBe(201);
      expect(commentres.get('Location')).toBeTruthy();

      // get the comments of post
      const getCommentsRes = await request(app.getHttpServer()).get(
        saveduri + '/comments',
      );
      expect(getCommentsRes.status).toBe(200);
      expect(getCommentsRes.body.length).toEqual(1);

      // delete the posts
      const deleteRes = await request(app.getHttpServer())
        .delete(saveduri)
        .set('Authorization', 'Bearer ' + jwttoken)
        .send();
      expect(deleteRes.status).toBe(403);
    });
  });

  describe('if user is logged in as (ADMIN)', () => {
    let jwttoken: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'admin', password: 'password' });
      expect(res.status).toBe(200);
      jwttoken = res.body.access_token;
    });

    it('/posts (DELETE) if none existing should return 404', async () => {
      const res = await request(app.getHttpServer())
        .delete('/posts/' + randomUUID())
        .set('Authorization', 'Bearer ' + jwttoken)
        .send();
      expect(res.status).toBe(404);
    });

    it('/posts admin can create a post', async () => {
      const res = await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ title: 'admin title', content: 'admin content' });
      expect(res.status).toBe(201);

      // cleanup so the seeded 3-post invariant holds for reruns
      const saveduri = res.get('Location') as string;
      const del = await request(app.getHttpServer())
        .delete(saveduri)
        .set('Authorization', 'Bearer ' + jwttoken)
        .send();
      expect(del.status).toBe(204);
    });

    it('/posts/:id/comments (POST) should return 403 (HasRoles USER only)', async () => {
      const list = await request(app.getHttpServer()).get('/posts');
      const firstPost = list.body[0].id;
      const res = await request(app.getHttpServer())
        .post('/posts/' + firstPost + '/comments')
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ content: 'admin comment' });
      expect(res.status).toBe(403);
    });

    it('an ADMIN can update a post authored by someone else', async () => {
      const owner = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'hantsy', password: 'password' });
      const created = await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', 'Bearer ' + owner.body.access_token)
        .send({ title: 'owned by hantsy', content: 'original content' });
      const uri = created.get('Location') as string;

      const res = await request(app.getHttpServer())
        .put(uri)
        .set('Authorization', 'Bearer ' + jwttoken)
        .send({ title: 'moderated', content: 'moderated content' });
      expect(res.status).toBe(204);
    });
  });

  describe('when a USER edits a post they do not own', () => {
    it('returns 403 POST_NOT_AUTHOR and leaves the document untouched', async () => {
      const owner = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'hantsy', password: 'password' });
      const created = await request(app.getHttpServer())
        .post('/posts')
        .set('Authorization', 'Bearer ' + owner.body.access_token)
        .send({ title: 'private draft', content: 'original' });
      const uri = created.get('Location') as string;

      // Register a distinct user so this is a genuine non-author rather than a
      // seeded account another spec may mutate.
      const username = 'intruder-' + randomUUID().slice(0, 8);
      await request(app.getHttpServer())
        .post('/register')
        .send({
          username,
          password: 'password',
          email: `${username}@example.com`,
          firstName: 'In',
          lastName: 'Truder',
        });
      const intruder = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username, password: 'password' });
      expect(intruder.status).toBe(200);

      const res = await request(app.getHttpServer())
        .put(uri)
        .set('Authorization', 'Bearer ' + intruder.body.access_token)
        .send({ title: 'hacked', content: 'hacked' });
      expect(res.status).toBe(403);
      expect(res.body.errorCode).toBe('POST_NOT_AUTHOR');

      const after = await request(app.getHttpServer()).get(uri);
      expect(after.body.title).toBe('private draft');
    });
  });
});
