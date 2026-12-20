# Protect your APIs with JWT Token

!!! note "NestJS version"
This guide was written for **NestJS 7** (mid-2020). Code samples, file paths
and dependency versions are preserved exactly as they were for that release,
so they deliberately differ from the current master branch, which runs
NestJS 12 with the application under the server directory.

In the last post, we connected to a MongoDB server and used a real database to replace the dummy data storage. In this post, we will explore how to protect your APIs when they are exposed to a client application.

When it comes to the security of a web application, it technically includes two things:

- **Authentication** — the application asks you to provide your principal, and then it identifies who you are.
- **Authorization** — based on your claims, it checks whether you have permission to perform certain operations.

[Passportjs](http://www.passportjs.org/) is one of the most popular authentication frameworks on the [Expressjs](https://expressjs.com/) platform. NestJS has great integration with Passport through its `@nestjs/passportjs` module. We will follow the [Authentication](https://docs.nestjs.com/techniques/authentication) chapter of the official guide to add _local_ and _jwt_ strategies to the application we built in the previous posts.

## Prerequisites

Install the Passport-related dependencies.

```bash
$ npm install --save @nestjs/passport passport passport-local @nestjs/jwt passport-jwt
$ npm install --save-dev @types/passport-local @types/passport-jwt 
```

Before starting the authentication work, let's generate some skeleton code.

First, generate an `AuthModule` and an `AuthService` .

```bash
nest g mo auth
nest g s auth
```

Authentication will work against the users of the application.

Similarly, create a standalone `UserModule` to handle user queries.

```bash
nest g mo user
nest g s user
```

OK, let's start fleshing out the `AuthModule`.

## Implementing Authentication

First of all, let's create some resources for the user model: the `Document` and the `Schema` file.

Create a new file under the _/user_ folder.

```typescript
import { SchemaFactory, Schema, Prop } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema()
export class User extends Document {
  @Prop({ require: true })
  readonly username: string;

  @Prop({ require: true })
  readonly email: string;

  @Prop({ require: true })
  readonly password: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
```

The `User` class wraps a Mongoose document, and `UserSchema` describes the `User` document.

Register `UserSchema` in `UserModule`; you can then use `Model<User>` to perform operations on `User` documents.

```typescript
@Module({
  imports: [MongooseModule.forFeature([{ name: 'users', schema: UserSchema }])],
  providers: [//...
  ],
  exports: [//...
  ],
})
export class UserModule {}
```

The _users_ string here serves as the _token_ that identifies different `Model` instances when injecting a `Model`. When a `UserSchema` is registered with Mongoose, the name attribute in the `MongooseModule.forFeature` above also becomes the collection name for `User ` documents.

Add a `findByUsername` method to `UserService`.

```typescript
@Injectable()
export class UserService {
  constructor(@InjectModel('users') private userModel: Model<User>) {}

  findByUsername(username: string): Observable<User | undefined> {
    return from(this.userModel.findOne({ username }).exec());
  }
}
```

In the `@Module` declaration of the `UserModule`, register `UserService` in `providers` and do not forget to add it to `exports`, so that other modules can use this service when importing `UserModule`.

```typescript
//...other imports
import { UserService } from './user.service';

@Module({
  providers: [UserService],
  exports:[UserService]//exposing users to other modules...
})
export class UserModule {}
```

Create a test for the `findByUsername` method.

```typescript
describe('UserService', () => {
  let service: UserService;
  let model: Model<User>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getModelToken('users'),
          useValue: {
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    model = module.get<Model<User>>(getModelToken('users'));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('findByUsername should return user', async () => {
    jest
      .spyOn(model, 'findOne')
      .mockImplementation((conditions: any, projection: any, options: any) => {
        return {
          exec: jest.fn().mockResolvedValue({
            username: 'hantsy',
            email: 'hantsy@example.com',
          } as User),
        } as any;
      });

    const foundUser = await service.findByUsername('hantsy').toPromise();
    expect(foundUser).toEqual({
      username: 'hantsy',
      email: 'hantsy@example.com',
    });
    expect(model.findOne).lastCalledWith({username: 'hantsy'});
    expect(model.findOne).toBeCalledTimes(1);
  });
});
```

`UserService` depends on a `Model<User>`; you can mock it with a provider and Jest's mocking features. The `jest.spyOn` method lets you stub the behavior of a method and watch its invocations.

Let's move on to `AuthModule`.

With `@nestjs/passpart`, setting up a Passport strategy is simple: just extend `PassportStrategy`. We will create two strategies here.

- `LocalStrategy` to handle authentication with the username and password fields from the request.
- `JwtStrategy` to handle authentication with the JWT token in the request header.

To keep it simple, generate the two files from the nest command line.

```bash
nest g class auth/local.strategy.ts --flat
nest g class auth/jwt.strategy.ts --flat
```

First, let's implement the `LocalStrategy`.

```typescript
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      usernameField: 'username',
      passwordField: 'password',
    });
  }

  validate(username: string, password: string): Observable<any> {
    return this.authService
      .validateUser(username, password)
      .pipe(throwIfEmpty(() => new UnauthorizedException()));
  }
}
```

In the constructor, `super` provides the essential options for the strategy in use; the local strategy requires the username and password fields.

The validate method checks the supplied credentials against the given information — here, the _username_ and _password_ provided in the request.

!!! tip "Passport-local details"
For more details about the configuration options and validation of the local strategy, see the [passport-local](http://www.passportjs.org/packages/passport-local/) project.

In `AuthService`, add a `validateUser` method.

```typescript
@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
  ) {}

  validateUser(username: string, pass: string): Observable<any> {
    return this.userService.findByUsername(username).pipe(
      map(user => {
        if (user && user.password === pass) {
          const { password, ...result } = user;
          return result;
        }
        return null;
      }),
    );
  }
}
```

!!! info "About password storage"
In a real application, we could use a crypto utility to hash and compare the input password. We will discuss that in a later post.

It invokes `findByUsername` on the `UserService` provided by `UserModule`. Import `UserModule` in the declaration of `AuthModule`.

```typescript
@Module({
  imports: [
    UserModule,
 	...]
    ...   
})
export class AuthModule {}
```

Let's create a method in `AppController` that performs authentication from the given username and password fields.

```typescript
@Controller()
export class AppController {
  constructor(private authService: AuthService) {}

  @UseGuards(LocalAuthGuard)
  @Post('auth/login')
  login(@Req() req: Request): Observable<any> {
    return this.authService.login(req.user);
  }
}
```

It simply calls the `login` method in `AuthService`.

```typescript
@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
  ) {}
  //...
  login(user: Partial<User>): Observable<any> {
    const payload = {
      sub: user.username,
      email: user.email,
      roles: user.roles,
    };
    return from(this.jwtService.signAsync(payload)).pipe(
      map(access_token => {
        access_token;
      }),
    );
  }
}
```

The `login` method generates a JWT-based access token for the authenticated principal.

The URI path `auth/login` is protected by the `LocalAuthGuard`.

```typescript
@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {}
```

Let's summarize how the local strategy works.

1. When a user hits _auth/login_ with `username` and `password`, the `LocalAuthGuard` is applied.
2. The `LocalAuthGuard` triggers `LocalStrategy`, invokes its `validate` method, and stores the result back in `request.user`.
3. Back in the controller, the user principal is read from `request`, a JWT token is generated, and it is sent back to the client.

After logging in, the `access token` can be extracted and put into the header of a new request to access the protected resources.

Now let's see how the JWT strategy works.

First, implement the `JwtStrategy`.

```typescript
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtConstants.secret,
    });
  }

  validate(payload: any) :any{
    return { email: payload.email, sub: payload.username };
  }
}
```

The constructor configures several options.

The `jwtFromRequest` option specifies how the token is extracted — from an HTTP cookie or from the request header `Authorization` .

If `ignoreExpiration` is false, the JWT's expiration date is checked when the token is decoded.

The `secretOrKey` is used to sign and verify the JWT token.

In the `validate` method, the payload holds the content of the **decoded** JWT claims. You can add custom validation based on the claims.

!!! tip "Passport-jwt details"
For more on the configuration options and the verify method, see the [passport-jwt](http://www.passportjs.org/packages/passport-jwt/) project.

In the declaration of `AuthModule`, import `JwtModule`; it offers a register method for adding the initial options used to sign the JWT token.

```typescript
@Module({
  imports: [
     // ...
    JwtModule.register({
      secret: jwtConstants.secret,
      signOptions: { expiresIn: '60s' },
    }),
  ],
  providers: [//..., 
      LocalStrategy, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}
```

Similarly, create a `JwtAuthGuard` and register it in the _providers_ of `AuthModule`.

```typescript
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt'){}
```

Create a method that returns the profile of the current user.

```typescript
@Controller()
export class AppController {
  constructor(private authService: AuthService) {}
  
  //...  
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Req() req: Request): any {
    return req.user;
  }
}
```

Let's review the workflow of the JWT strategy.

1. Given a JWT token `XXX`, access _/profile_ with the header `Authorization:Bearer XXX`.
2. The `JwtAuthGuard` triggers `JwtStrategy`, calls its `validate` method, and stores the result back in `request.user`.
3. The `getProfile` method sends the `request.user` to the client.

If you want to set a default strategy, change the `PassportModule` usage in the declaration of `AuthModule` to the following.

```typescript
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    //...
})
export class AuthModule {}
```

NestJS provides several application lifecycle hooks at runtime. In your code you can observe these lifecycle events and perform specific tasks for your application.

For example, create a data initializer for the `Post` model to insert sample data.

```typescript
@Injectable()
export class UserDataInitializerService
  implements OnModuleInit, OnModuleDestroy {
  constructor(@InjectModel('users') private userModel: Model<User>) {}
  onModuleInit(): void {
    console.log('(UserModule) is initialized...');
    this.userModel
      .create({
        username: 'hantsy',
        password: 'password',
        email: 'hantsy@example.com',
      })
      .then(data => console.log(data));
  }
  onModuleDestroy(): void {
    console.log('(UserModule) is being destroyed...');
    this.userModel
      .deleteMany({})
      .then(del => console.log(`deleted ${del.deletedCount} rows`));
  }
}
```

!!! tip "Lifecycle events"
For more information about the lifecycle hooks, see the [Lifecycle events](https://docs.nestjs.com/fundamentals/lifecycle-events) chapter of the official docs.

## Run the application

Open a terminal and start the application by executing the following command.

```bash
npm run start
```

Log in with the _username/password_ pair.

```bash
>curl http://localhost:3000/auth/login -d "{\"username\":\"hantsy\", \"password\":\"password\"}" -H "Content-Type:application/json"
>{"access_token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1cG4iOiJoYW50c3kiLCJzdWIiOiI1ZjJkMGU0ODZhOTZiZTEyMDBmZWZjZWMiLCJlbWFpbCI6ImhhbnRzeUBleGFtcGxlLmNvbSIsInJvbGVzIjpbIlVTRVIiXSwiaWF0IjoxNTk2Nzg4NDg5LCJleHAiOjE1OTY3OTIwODl9.4oYpKTikoTfeeaUBoEFr9d1LPcN1pYqHjWXRuZXOfek"}
```

Now access the _/profile_ endpoint with this _access_token_.

```bash
>curl http://localhost:3000/profile -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1cG4iOiJoYW50c3kiLCJzdWIiOiI1ZjJkMGU0ODZhOTZiZTEyMDBmZWZjZWMiLCJlbWFpbCI6ImhhbnRzeUBleGFtcGxlLmNvbSIsInJvbGVzIjpbIlVTRVIiXSwiaWF0IjoxNTk2Nzg4NDg5LCJleHAiOjE1OTY3OTIwODl9.4oYpKTikoTfeeaUBoEFr9d1LPcN1pYqHjWXRuZXOfek"
{"username":"hantsy","email":"hantsy@example.com","id":"5f2d0e486a96be1200fefcec","roles":["USER"]}
```

Grab [the source code from my GitHub](https://github.com/hantsy/nestjs-sample) and switch to the branch [feat/auth](https://github.com/hantsy/nestjs-sample/blob/feat/auth).
