# Testing NestJS applications

> **Note — NestJS version:** this guide was written for **NestJS 7** (mid-2020).
> Code samples, file paths and dependency versions are preserved exactly as they
> were for that release, so they deliberately differ from the current master
> branch, which runs NestJS 12 with the application under the server directory.

In the previous posts, I wrote a lot of test code to verify that the application works as expected.

NestJS ships with out-of-the-box integration for [Jest](https://github.com/facebook/jest) and [Supertest](https://github.com/visionmedia/supertest), plus a testing harness for unit tests and end-to-end (e2e) tests.

## NestJS test harness

Like Angular's `TestBed`, NestJS provides a similar `Test` facility for assembling NestJS components in your tests.

```typescript
beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

```

Similar to the attributes of the `@Module` decorator, `creatTestingModule` declares the components that will be used in the tests.

We have already seen how to test a service in a NestJS application, e.g. in `post.service.spec.ts`.

There are several approaches to isolating the dependencies of a service:

- Create a fake service to replace the real one, and register it in the `providers` .

  ```typescript
  providers: [
      {
          provide: UserService,
          useClass: FakeUserService
      }
  ],
  ```

- Use a mock instance instead.

  ```type
  providers: [
      provide: UserService,
      useValue: {
          send: jest.fn()
      }
  ],
  ```

- For simple service providers, you can step outside the NestJS harness: create a fake dependency and instantiate your service directly with `new` in the `setup` hooks.

You can also import modules in `Test.createTestingModule`.

```typescript
Test.createTestingModule({
        imports: []
       })
```

To replace a service defined in an imported module, call `override` on the testing module builder.

```typescript
Test.createTestingModule({
        imports: []
       })
       .override(...)
```

## Jest Tips and Tricks

NestJS testing relies heavily on Jest. I spent a lot of time working out how to test every kind of component in a NestJS application.

### Mocking external classes or functions

For example, `mongoose.connect` requires a real MongoDB server to connect to, so mock the `createConnection` of `mongoose` instead.

Set up the mocks before importing the module.

```typescript
jest.mock('mongoose', () => ({
    createConnection: jest.fn().mockImplementation(
        (uri:any, options:any)=>({} as any)
    ),
    Connection: jest.fn()
}))

//...
import { Connection, createConnection } from 'mongoose';
//
```

When the database provider is instantiated, assert that `createConnection` was called.

```typescript
it('connect is called', () => {
    //expect(conn).toBeDefined();
    //expect(createConnection).toHaveBeenCalledTimes(1); // it is 2 here. why?
    expect(createConnection).toHaveBeenCalledWith("mongodb://localhost/blog", {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        //see: https://mongoosejs.com/docs/deprecations.html#findandmodify
        useFindAndModify: false
    });
})
```

### Mock parent classes through the prototype

Have a look at the local auth guard tests.

Mock the `canActivate` method on the parent prototype.

```typescript
describe('LocalAuthGuard', () => {
  let guard: LocalAuthGuard;
  beforeEach(() => {
    guard = new LocalAuthGuard();
  });
  it('should be defined', () => {
    expect(guard).toBeDefined();
  });
  it('should return true for `canActivate`', async () => {
    AuthGuard('local').prototype.canActivate = jest.fn(() =>
      Promise.resolve(true),
    );
    AuthGuard('local').prototype.logIn = jest.fn(() => Promise.resolve());
    expect(await guard.canActivate({} as ExecutionContext)).toBe(true);
  });

});
```

### Extract functionality into standalone functions where possible

Take a look at `user.model.ts`: the pre-`save` hook and the custom `comparePassword` method are extracted into standalone functions.

```typescript
async function preSaveHook(next) {

  // Only run this function if password was modified
  if (!this.isModified('password')) return next();

  // Hash the password
  const password = await hash(this.password, 12);
  this.set('password', password);

  next();
}

UserSchema.pre<User>('save', preSaveHook);

function comparePasswordMethod(password: string): Observable<boolean> {
  return from(compare(password, this.password));
}

UserSchema.methods.comparePassword = comparePasswordMethod;
```

They are then easy to test like plain functions.

```typescript
describe('preSaveHook', () => {
    test('should execute next middleware when password is not modified', async () => {
        const nextMock = jest.fn();
        const contextMock = {
            isModified: jest.fn()
        };
        contextMock.isModified.mockReturnValueOnce(false);
        await preSaveHook.call(contextMock, nextMock);
        expect(contextMock.isModified).toBeCalledWith('password');
        expect(nextMock).toBeCalledTimes(1);
    });

    test('should set password when password is modified', async () => {
        const nextMock = jest.fn();
        const contextMock = {
            isModified: jest.fn(),
            set: jest.fn(),
            password: '123456'
        };
        contextMock.isModified.mockReturnValueOnce(true);
        await preSaveHook.call(contextMock, nextMock);
        expect(contextMock.isModified).toBeCalledWith('password');
        expect(nextMock).toBeCalledTimes(1);
        expect(contextMock.set).toBeCalledTimes(1);
    });
});
```

## End-to-end testing

NestJS works together with Supertest to send requests against the running application.

Use `beforeAll` and `afterAll` to start and stop the application, then use `request` to send an HTTP request to the server and assert on the response.

```typescript
import * as request from 'supertest';
//...

describe('API endpoints testing (e2e)', () => {
    let app: INestApplication;
    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.enableShutdownHooks();
        app.useGlobalPipes(new ValidationPipe());
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    // an example of using supertest reqruest.
    it('/posts (GET)', async () => {
        const res = await request(app.getHttpServer()).get('/posts').send();
        expect(res.status).toBe(200);
        expect(res.body.length).toEqual(3);
    });
}
```

For more details, see the complete e2e tests in the [test folder](https://github.com/hantsy/nestjs-sample/tree/feat/user/test).
