# Handling user registration

!!! note "NestJS version"
This guide was written for **NestJS 7** (mid-2020). Code samples, file paths
and dependency versions are preserved exactly as they were for that release,
so they deliberately differ from the current master branch, which runs
NestJS 12 with the application under the server directory.

In the previous posts, the sample user data was initialized by a service that listens for the `OnMoudleInit` event.

In this post we will add an endpoint that handles user registration requests, including:

- Exposing a _/register_ endpoint for the registration process
- Hashing passwords with bcrypt
- Sending notifications via the SendGrid mail service

## Registering a new user

Generate a register controller.

```bash
nest g controller user/register --flat
```

Fill in the following content in `RegisterController`.

```typescript
// user/register.controller.ts

@Controller('register')
export class RegisterController {
    constructor(private userService: UserService) { }

    @Post()
    register(
        @Body() registerDto: RegisterDto,
        @Res() res: Response): Observable<Response> {
        const username = registerDto.username;

        return this.userService.existsByUsername(username).pipe(
            flatMap(exists => {
                if (exists) {
                    throw new ConflictException(`username:${username} is existed`)
                }
                else {
                    const email = registerDto.email;
                    return this.userService.existsByEmail(email).pipe(
                        flatMap(exists => {
                            if (exists) {
                                throw new ConflictException(`email:${email} is existed`)
                            }
                            else {
                                return this.userService.register(registerDto).pipe(
                                    map(user =>
                                        res.location('/users/' + user.id)
                                            .status(201)
                                            .send()
                                    )
                                );
                            }
                        })
                    );
                }
            })
        );
    }
}
```

The code above checks whether the username and the email are already taken, then saves the new user to MongoDB.

Add the missing methods to `UserService`.

```typescript
@Injectable()
export class UserService {
    
  existsByUsername(username: string): Observable<boolean> {
    return from(this.userModel.exists({ username }));
  }

  existsByEmail(email: string): Observable<boolean> {
    return from(this.userModel.exists({ email }));
  }

  register(data: RegisterDto): Observable<User> {

    const created = this.userModel.create({
      ...data,
      roles: [RoleType.USER]
    });

    return from(created);
  }
  //...
}
```

Create a DTO class that represents the user registration request. First, generate the DTO skeleton.

```bash
nest g class user/register.dto --flat
```

Then fill in the following content.

```typescript
import { IsEmail, IsNotEmpty, MaxLength, MinLength } from "class-validator";

export class RegisterDto {
    @IsNotEmpty()
    readonly username: string;

    @IsNotEmpty()
    @IsEmail()
    readonly email: string;

    @IsNotEmpty()
    @MinLength(8, { message: " The min length of password is 8 " })
    @MaxLength(20, { message: " The password can't accept more than 20 characters " })
    // @Matches(/^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])[0-9a-zA-Z]{8,20}$/,
    //     { message: " A password at least contains one numeric digit, one supercase char and one lowercase char" }
    // )
    readonly password: string;

    @IsNotEmpty()
    readonly firstName?: string;

    @IsNotEmpty()
    readonly lastName?: string;
}
```

In the code above, `@IsNotEmpty()`, `@IsEmail`, `@MinLength()`, `@MaxLength()`, and `@Matches()` come from `class-validator`. If you have experience with Java EE/Jakarta EE Bean Validation or Hibernate Validator, these annotations are easy to understand.

- `@IsNotEmpty()` checks whether the given value is empty
- `@IsEmail` validates that the input string is in a valid email format
- `@MinLength()` and `@MaxLength()` limit the length range of the input value
- `@Matches()` is flexible enough for custom regular-expression matches

!!! info
For more on using class-validator, see the [typestack/class-validator](https://github.com/typestack/class-validator) project for details.

In the previous posts, we applied a global `ValidationPipe` to the `bootstrap` function in the `main.ts` entry file. When registering with invalid data, it will return a 400 error.

```bash
 $ curl http://localhost:3000/register -d "{}" {"statusCode":400,"message":["username should not be empty","email must be an em ail","email should not be empty"," The password can't accept more than 20 charac ters "," The min length of password is 8 ","password should not be empty","first Name should not be empty","lastName should not be empty"],"error":"Bad Request"}
```

Add a test for the `RegisterController`.

```typescript
describe('Register Controller', () => {
  let controller: RegisterController;
  let service: UserService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RegisterController],
      providers: [
        {
          provide: UserService,
          useValue: {
            register: jest.fn(),
            existsByUsername: jest.fn(),
            existsByEmail: jest.fn()
          },
        },
      ]
    }).compile();

    controller = module.get<RegisterController>(RegisterController);
    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should throw ConflictException when username is existed ', async () => {
      const existsByUsernameSpy = jest.spyOn(service, 'existsByUsername').mockReturnValue(of(true));
      const existsByEmailSpy = jest.spyOn(service, 'existsByEmail').mockReturnValue(of(true));
      const saveSpy = jest.spyOn(service, 'register').mockReturnValue(of({} as User));

      const responseMock = {
        location: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis()
      } as any;
      try {
        await controller.register({ username: 'hantsy' } as RegisterDto, responseMock).toPromise();
      } catch (e) {
        expect(e).toBeDefined();
        expect(existsByUsernameSpy).toBeCalledWith('hantsy');
        expect(existsByEmailSpy).toBeCalledTimes(0);
        expect(saveSpy).toBeCalledTimes(0)
      }
    });

    it('should throw ConflictException when email is existed ', async () => {
      const existsByUsernameSpy = jest.spyOn(service, 'existsByUsername').mockReturnValue(of(false));
      const existsByEmailSpy = jest.spyOn(service, 'existsByEmail').mockReturnValue(of(true));
      const saveSpy = jest.spyOn(service, 'register').mockReturnValue(of({} as User));

      const responseMock = {
        location: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis()
      } as any;
      try {
        await controller.register({ username: 'hantsy', email: 'hantsy@example.com' } as RegisterDto, responseMock).toPromise();
      } catch (e) {
        expect(e).toBeDefined();
        expect(existsByUsernameSpy).toBeCalledWith('hantsy');
        expect(existsByEmailSpy).toBeCalledWith('hantsy@example.com');
        expect(saveSpy).toBeCalledTimes(0)
      }
    });

    it('should save when username and email are available ', async () => {
      const existsByUsernameSpy = jest.spyOn(service, 'existsByUsername').mockReturnValue(of(false));
      const existsByEmailSpy = jest.spyOn(service, 'existsByEmail').mockReturnValue(of(false));
      const saveSpy = jest.spyOn(service, 'register').mockReturnValue(of({ _id: '123' } as User));

      const responseMock = {
        location: jest.fn().mockReturnThis(),
        status: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis()
      } as any;

      const locationSpy = jest.spyOn(responseMock, 'location');
      const statusSpy = jest.spyOn(responseMock, 'status');
      const sendSpy = jest.spyOn(responseMock, 'send');

      await controller.register({ username: 'hantsy', email: 'hantsy@example.com' } as RegisterDto, responseMock).toPromise();

      expect(existsByUsernameSpy).toBeCalledWith('hantsy');
      expect(existsByEmailSpy).toBeCalledWith('hantsy@example.com');
      expect(saveSpy).toBeCalledTimes(1);
      expect(locationSpy).toBeCalled();
      expect(statusSpy).toBeCalled();
      expect(sendSpy).toBeCalled();

    });
  });
});
```

In the test code above, we cover all the conditions and make sure every branch in `RegisterController` is hit.

Likewise, add tests for the newly added methods in `UserService`; I skip the testing code here — please check the [source code](https://github.com/hantsy/nestjs-sample/tree/feat/user) yourself.

## Hashing passwords

In the earlier posts, the password field in the user document was stored as plain text. In a real-world application, we should choose a hash algorithm to encode the password for security.

Bcrypt is very popular for password hashing.

Install `bcypt` first.

```bash
npm install --save bcrypt
```

When saving a new user, hash the password before persisting it. Add a pre-save hook to the `User` model.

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
```

The `preSave` hook is invoked before the new user data is persisted into MongoDB.

When a user tries to log in with a username and password pair, the password must be checked against the one in the database.

Add a method to the `User` model.

```typescript
function comparePasswordMethod(password: string): Observable<boolean> {
  return from(compare(password, this.password));
}

UserSchema.methods.comparePassword = comparePasswordMethod;
```

Change the `validateUser` method of `AuthService` to check the password match there.

```typescript
flatMap((user) => {
    const { _id, password, username, email, roles } = user;
    return user.comparePassword(pass).pipe(map(m => {
        if (m) {
            return { id: _id, username, email, roles } as UserPrincipal;
        }else {
            throw new UnauthorizedException('username or password is not matched')
        }
    }))
```

Testing the hooks of the `User` model is a little tricky; to simplify the testing work, I extracted the hooks into standalone functions and mocked the calling context in the tests.

```typescript
// see: https://stackoverflow.com/questions/58701700/how-do-i-test-if-statement-inside-my-mongoose-pre-save-hook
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

Explore other tests for `comparePasswordMethod` and friends in the [user.mdoel.spec.ts](https://github.com/hantsy/nestjs-sample/blob/feat/user/src/database/user.mdoel.spec.ts).

Now run the application and watch the user initialization in the console log: as you can see, the password stored in MongoDB is hashed.

```typescript
(UserModule) is initialized...
[
  {
    roles: [ 'USER' ],
    _id: 5f477055fb9a2b3fa4cb1c21,
    username: 'hantsy',
    password: '$2b$12$/spjKM3Vdf5vRJE9u2cHaulIAWzKMbNVSyHjMp9E9PifbSEHTQrJy',
    email: 'hantsy@example.com',
    createdAt: 2020-08-27T08:35:33.800Z,
    updatedAt: 2020-08-27T08:35:33.800Z,
    __v: 0
  },
  {
    roles: [ 'ADMIN' ],
    _id: 5f477055fb9a2b3fa4cb1c22,
    username: 'admin',
    password: '$2b$12$kFhASRJPkb/WD99J4uZrf.ZkkeKghpvf/6pgVGQArGiIgXu5aNMe.',
    email: 'admin@example.com',
    createdAt: 2020-08-27T08:35:33.801Z,
    updatedAt: 2020-08-27T08:35:33.801Z,
    __v: 0
  }
]
```

## Registration welcome notification

Generally, in a real-world application, a welcome email should be sent to the newly registered user once the registration completes successfully.

Several modules can be used to send emails from Node.js applications, for example `nodemailer`. There are also cloud services for email, such as [SendGrid](https://sendgrid.com/), and an existing NestJS module integrates SendGrid with NestJS — see the [ntegral/nestjs-sendgrid](https://github.com/ntegral/nestjs-sendgrid) project.

In this sample, we will not use the existing one; instead, we create a small home-grown module for this application.

Install the SendGrid npm package first.

```bash
npm i @sendgrid/mail
```

Generate a SendGrid module and a SendGrid service.

```bash
nest g mo sendgrid
nest g s sendgrid
```

Add the following content into the `SendgridService`.

```typescript
@Injectable()
export class SendgridService {

    constructor(@Inject(SENDGRID_MAIL) private mailService: MailService) { }

    send(data: MailDataRequired): Observable<any>{
        //console.log(this.mailService)
        return from(this.mailService.send(data, false))
    }

}
```

Create a provider that exposes the `MailService` from the `@sendgrid/mail` package.

```typescript
export const sendgridProviders = [
    {
      provide: SENDGRID_MAIL,
      useFactory: (config: ConfigType<typeof sendgridConfig>): MailService =>
        {
            const mail = new MailService();
            mail.setApiKey(config.apiKey);
            mail.setTimeout(5000);
            //mail.setTwilioEmailAuth(username, password)
            return mail;
        },
      inject: [sendgridConfig.KEY],
    }
  ];

```

Accordingly, add a config for SendGrid.

```typescript
//config/sendgrid.config.ts
export default registerAs('sendgrid', () => ({
  apiKey: process.env.SENDGRID_API_KEY || 'SG.test',
}));
```

!!! info
Sign up for SendGrid and generate an API key for your application to send emails.

Declare the SendGrid-related config, provider, and service in `SendgridModule`.

```typescript
@Module({
  imports: [ConfigModule.forFeature(sendgridConfig)],
  providers: [...sendgridProviders, SendgridService],
  exports: [...sendgridProviders, SendgridService]
})
export class SendgridModule { }
```

Change the register method in `UserService`.

```typescript

    const msg = {
      from: 'hantsy@gmail.com', // Use the email address or domain you verified above
      subject: 'Welcome to Nestjs Sample',
      templateId: "d-cc6080999ac04a558d632acf2d5d0b7a",
      personalizations: [
        {
          to: data.email,
          dynamicTemplateData: { name: data.firstName + ' ' + data.lastName },
        }
      ]

    };
    return this.sendgridService.send(msg).pipe(
      catchError(err=>of(`sending email failed:${err}`)),
      tap(data => console.log(data)),
      flatMap(data => from(created)),
    );
```

!!! info
The templateId is the id of the template managed by SendGrid, which has a great web UI for composing and managing email templates.

Ideally, a user registration process should be split into two steps.

- Validate the data from the registration form and persist it into MongoDB, then send a verification code to confirm the registered phone number, email address, etc. At this stage, the user account remains suspended until verified.
- The registered user receives the verification code or a link in the email, enters it on the verification page or clicks the link directly, and gets verified. At this stage, the user account is activated.

Grab [the source code from my GitHub](https://github.com/hantsy/nestjs-sample) and switch to the branch [feat/user](https://github.com/hantsy/nestjs-sample/blob/feat/user).
