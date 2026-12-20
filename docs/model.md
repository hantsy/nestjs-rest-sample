# Dealing with model relations

!!! note "NestJS version"
This guide was written for **NestJS 7** (mid-2020). Code samples, file paths
and dependency versions are preserved exactly as they were for that release,
so they deliberately differ from the current master branch, which runs
NestJS 12 with the application under the server directory.

In the last post we added authentication to the application. You may be wondering: can I add some fields to the `Post` document that remember the user who created it, and the one who last updated it?

When I came to the `Post` model and tried to add fields to set up the auditors, I could not find a simple way to do it. After some research and a question in the NestJS channel on Discord, I was told that `@nestjs/mongoose` cannot deal with the relations between documents.

Here are the suggestions I got from the community.

- Use [Typegoose](https://github.com/typegoose/typegoose) instead of `@nestjs/mongoose` — see the [typegoose doc](https://typegoose.github.io/typegoose/) for details. There is also [nestjs-typegoose](https://github.com/kpfromer/nestjs-typegoose), which bridges Typegoose to the NestJS world.
- Give up `@nestjs/mongoose` and fall back to the raw `mongoose` APIs instead.

I have some experience of Express and Mongoose written in legacy ES5, so in this post I will switch to the pure Mongoose API to replace the modeling code from the previous post. With the help of `@types/mongoose`, it is easy to apply static types to the Mongoose schemas, documents, and models.

## Redefining the models with the Mongoose API

We will clean up the model code one by one, following these steps.

1. Clean up the document definition interfaces.
2. Redefine the schema for the related documents using the Mongoose APIs.
3. Define the Mongoose models and provide them to the NestJS dependency injection container.
4. Create a custom provider that connects to MongoDB using the Mongoose APIs.
5. Finally, remove the `@nestjs/mongoose` dependency.

First, let's have a look at `Post`. In `post.model.ts`, fill in the following content:

```typescript
import { Document, Schema, SchemaTypes } from 'mongoose';
import { User } from './user.model';

export interface Post extends Document {
  readonly title: string;
  readonly content: string;
  readonly createdBy?: Partial<User>;
  readonly updatedBy?: Partial<User>;
}

export const PostSchema = new Schema(
  {
    title: SchemaTypes.String,
    content: SchemaTypes.String,
    createdBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
    updatedBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
  },
  { timestamps: true },
);
```

The `PostSchema` is defined in a type-safe way; everything supported can be found by navigating `SchemeTypes`. The `createdBy` and `updatedBy` fields are references to the `User` document. The `{ timestamps: true }` option appends `createdAt` and `updatedAt` to the document and fills these two fields with the current timestamp automatically when saving and updating documents.

Create a `database.providers.ts` file to declare the `Post` model. We also create a provider for the MongoDB connection.

```typescript
import { PostSchema, Post } from './post.model';
import {
  DATABASE_CONNECTION,
  POST_MODEL
} from './database.constants';

export const databaseProviders = [
  {
    provide: DATABASE_CONNECTION,
    useFactory: (): Promise<typeof mongoose> =>
      connect('mongodb://localhost/blog', {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      }),
  },
  {
    provide: POST_MODEL,
    useFactory: (connection: Connection) =>
      connection.model<Post>('Post', PostSchema, 'posts'),
    inject: [DATABASE_CONNECTION],
  },
//...
];

```

!!! tip "Custom providers"
For more information on creating custom providers, see the [custom providers](https://docs.nestjs.com/fundamentals/custom-providers) chapter of the official docs.

For convenience when using the injection tokens, create a `database.constant.ts` file that defines the constants used in the following steps.

```type
export const DATABASE_CONNECTION = 'DATABASE_CONNECTION';
export const POST_MODEL = 'POST_MODEL';
export const USER_MODEL = 'USER_MODEL';
export const COMMENT_MODEL = 'COMMENT_MODEL';
```

Create a `database.module.ts` file, and define a `Module` that collects the Mongoose-related resources.

```typescript
@Module({
  providers: [...databaseProviders],
  exports: [...databaseProviders],
})
export class DatabaseModule {}
```

To better organize the code, move all model-related files into the `database` folder.

Import `DatabaseModule` in the `AppModule`.

```typescript
@Module({
  imports: [
    DatabaseModule,
//...
})
export class AppModule {}
```

Now, in `post.service.ts`, change the injection of `Model<Post>` to the following.

```typesc
 constructor(
    @Inject(POST_MODEL) private postModel: Model<Post>,
    //...
    ){...}
```

In the tests, change the injection token from the class name to the constant value we defined, e.g.

```typescript
module.get<Model<Post>>(POST_MODEL)
```

Similarly, update `user.model.ts` and the related code.

```typescript
//database/user.model.ts
export interface User extends Document {
  readonly username: string;
  readonly email: string;
  readonly password: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly roles?: RoleType[];
}

const UserSchema = new Schema(
  {
    username: SchemaTypes.String,
    password: SchemaTypes.String,
    email: SchemaTypes.String,
    firstName: { type: SchemaTypes.String, required: false },
    lastName: { type: SchemaTypes.String, required: false },
    roles: [
      { type: SchemaTypes.String, enum: ['ADMIN', 'USER'], required: false },
    ],
    //   createdAt: { type: SchemaTypes.Date, required: false },
    //   updatedAt: { type: SchemaTypes.Date, required: false },
  },
  { timestamps: true },
);

UserSchema.virtual('name').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

export const userModelFn = (conn: Connection) =>
  conn.model<User>('User', UserSchema, 'users');


//database/role-type.enum.ts
export enum RoleType {
  ADMIN = 'ADMIN',
  USER = 'USER',
}

//database/database.providers.ts
export const databaseProviders = [
    //...
  {
    provide: USER_MODEL,
    useFactory: (connection: Connection) => userModelFn(connection),
    inject: [DATABASE_CONNECTION],
  },
];

//user/user.service.ts
@Injectable()
export class UserService {
  constructor(@Inject(USER_MODEL) private userModel: Model<User>) {}
  //...	
}
```

Create another model, `Comment`, as a sub-document of `Post`. A comment holds a reference to its post.

```typescript
export interface Comment extends Document {
  readonly content: string;
  readonly post?: Partial<Post>;
  readonly createdBy?: Partial<User>;
  readonly updatedBy?: Partial<User>;
}

export const CommentSchema = new Schema(
  {
    content: SchemaTypes.String,
    post: { type: SchemaTypes.ObjectId, ref: 'Post', required: false },
    createdBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
    updatedBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
  },
  { timestamps: true },
);
```

Register it in `databaseProviders`.

```typescript
export const databaseProviders = [
  //...
  {
    provide: COMMENT_MODEL,
    useFactory: (connection: Connection) =>
      connection.model<Post>('Comment', CommentSchema, 'comments'),
    inject: [DATABASE_CONNECTION],
  },
 ]
```

Update `PostService` to add two methods.

```typescript
//post/post.service.ts
export class PostService {
  constructor(
    @Inject(POST_MODEL) private postModel: Model<Post>,
    @Inject(COMMENT_MODEL) private commentModel: Model<Comment>
  ) {}
    //...
    //  actions for comments
  createCommentFor(id: string, data: CreateCommentDto): Observable<Comment> {
    const createdComment = this.commentModel.create({
      post: { _id: id },
      ...data,
      createdBy: { _id: this.req.user._id },
    });
    return from(createdComment);
  }

  commentsOf(id: string): Observable<Comment[]> {
    const comments = this.commentModel
      .find({
        post: { _id: id },
      })
      .select('-post')
      .exec();
    return from(comments);
  }
}    
```

`CreateCommentDto` is a simple POJO that collects the data from the request body.

```typescript
//post/create-comment.dto.ts
export class CreateCommentDto {
  readonly content: string;
}
```

Open `PostController` and add two methods.

```typescript
export class PostController {
  constructor(private postService: PostService) {}

  //...
  @Post(':id/comments')
  createCommentForPost(
    @Param('id') id: string,
    @Body() data: CreateCommentDto,
  ): Observable<Comment> {
    return this.postService.createCommentFor(id, data);
  }

  @Get(':id/comments')
  getAllCommentsOfPost(@Param('id') id: string): Observable<Comment[]> {
    return this.postService.commentsOf(id);
  }
}
```

In the last post we created the authentication; to protect the save and update operations, you can put a `JwtGuard` on the methods of the controllers.

If you want finer-grained access control, you need to consider `Authorization`. Most of the time, the simplest way is to introduce RBAC.

## Role-based access control

Assume there are two roles defined in this application, `USER` and `ADMIN`. In fact, we have already defined an enum class that serves this purpose.

NestJS provides a simple way to set metadata on methods via decorators.

```typescript
import { SetMetadata } from '@nestjs/common';
import { RoleType } from '../database/role-type.enum';
import { HAS_ROLES_KEY } from './auth.constants';

export const HasRoles = (...args: RoleType[]) => SetMetadata(HAS_ROLES_KEY, args);
```

Create a specific `Guard` that reads the metadata, compares it with the user object in the request, and decides whether to allow the user to access the controlled resources.

```typescript
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const roles = this.reflector.get<RoleType[]>(
      HAS_ROLES_KEY,
      context.getHandler(),
    );
    if (!roles) {
      return true;
    }

    const { user }= context.switchToHttp().getRequest() as AuthenticatedRequest;
    return user.roles && user.roles.some(r => roles.includes(r));
  }
}
```

For example, creating a `Post` document requires the `USER` role.

```typescript
export class PostController {
  constructor(private postService: PostService) {}
    
  @Post('')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HasRoles(RoleType.USER, RoleType.ADMIN)
  createPost(@Body() post: CreatePostDto): Observable<BlogPost> {
    //...
  }
    
}    
```

You can add further rules to resource access, for example the `USER` role is required to update a ` Post`, and `ADMIN` to delete a `Post`.

## Adding auditing info

With roles in place to control access to the resources, we can now record the current user who creates or updates a post.

There is one obstacle: to read the authenticated user from the request and set the `createdBy` and `updatedBy` fields in `PostService`, you would need to inject a request into it — but `PostService` is singleton-scoped, so that is not possible. Instead, declare `PostService` as `REQUEST`-scoped, and injecting the request instance becomes possible.

```typescript
@Injectable({ scope: Scope.REQUEST })
export class PostService {
  constructor(
    @Inject(POST_MODEL) private postModel: Model<Post>,
    @Inject(COMMENT_MODEL) private commentModel: Model<Comment>,
    @Inject(REQUEST) private req: AuthenticatedRequest,
  ) {}
    
  //...
  save(data: CreatePostDto): Observable<Post> {
    const createPost = this.postModel.create({
      ...data,
      createdBy: { _id: this.req.user._id },
    });
    return from(createPost);
  }
 
  update(id: string, data: UpdatePostDto): Observable<Post> {
    return from(
      this.postModel
        .findOneAndUpdate(
          { _id: id },
          { ...data, updatedBy: { _id: this.req.user._id } },
        )
        .exec(),
    );
  }
 
 //  actions for comments
  createCommentFor(id: string, data: CreateCommentDto): Observable<Comment> {
    const createdComment = this.commentModel.create({
      post: { _id: id },
      ...data,
      createdBy: { _id: this.req.user._id },
    });
    return from(createdComment);
  }    
}    
```

By NestJS convention, `PostController` must also be made `REQUEST`-scoped.

```typescript
@Controller({path:'posts', scope:Scope.REQUEST})
export class PostController {...}
```

In the test code, you have to use `resolve` instead of `get` to obtain the instance from the NestJS testing harness.

```typescript
describe('Post Controller', () => {
  describe('Replace PostService in provider(useClass: PostServiceStub)', () => {
    let controller: PostController;

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          {
            provide: PostService,
            useClass: PostServiceStub,
          },
        ],
        controllers: [PostController],
      }).compile();

      controller = await module.resolve<PostController>(PostController);// use resovle here....
    });
  ...
```

`PostService` also needs to be changed to request-scoped.

```typescript
@Injectable({ scope: Scope.REQUEST })
export class PostService {...}
```

In `post.service.spec.ts`, the mocking setup has to be updated accordingly.

```typescript
describe('PostService', () => {
  let service: PostService;
  let model: Model<Post>;
  let commentModel: Model<Comment>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostService,
        {
          provide: POST_MODEL,
          useValue: {
            new: jest.fn(),
            constructor: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
            remove: jest.fn(),
            exec: jest.fn(),
            deleteMany: jest.fn(),
            deleteOne: jest.fn(),
            updateOne: jest.fn(),
            findOneAndUpdate: jest.fn(),
            findOneAndDelete: jest.fn(),
          },
        },
        {
          provide: COMMENT_MODEL,
          useValue: {
            new: jest.fn(),
            constructor: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            updateOne: jest.fn(),
            deleteOne: jest.fn(),
            update: jest.fn(),
            create: jest.fn(),
            remove: jest.fn(),
            exec: jest.fn(),
          },
        },
        {
          provide: REQUEST,
          useValue: {
            user: {
              id: 'dummyId',
            },
          },
        },
      ],
    }).compile();

    service = await module.resolve<PostService>(PostService);
    model = module.get<Model<Post>>(POST_MODEL);
    commentModel = module.get<Model<Comment>>(COMMENT_MODEL);
  });
    
//...
```

## Run the application

Now that the cleanup is done, run the application to make sure it still works as expected.

```bash
> npm run start
```

Use `curl` to test the endpoints exposed by the application.

```bash

$ curl http://localhost:3000/auth/login -d "{\"username\":\"hantsy\",\"password\":\"password\"}" -H "Content-Type:application/json" 

{"access_token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1cG4iOiJoYW50c3kiLCJzdWIiOiI1ZWYwYjdkNTRkMDY3MzIxMTQxODQ1ZjYiLCJlbWFpbCI6ImhhbnRzeUBleGFtcGxlLmNvbSIsInJvbGVzIjpbIlVTRVIiXSwiaWF0IjoxNTkyODM0MDE3LCJleHAiOjE1OTI4Mzc2MTd9.Jx53KIWHgyPADhLr-LhjW-iu1e8hD650e9nduGgJ8Bw"}

$ curl -X POST http://localhost:3000/posts -d "{\"title\":\"my title\",\"content\":\"my content\"}" -H "Content-Type:application/json" -H "Authorization:Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1cG4iOiJoYW50c3kiLCJzdWIiOiI1ZWYwYjdkNTRkMDY3MzIxMTQxODQ1ZjYiLCJlbWFpbCI6ImhhbnRzeUBleGFtcGxlLmNvbSIsInJvbGVzIjpbIlVTRVIiXSwiaWF0IjoxNTkyODM0MDE3LCJleHAiOjE1OTI4Mzc2MTd9.Jx53KIWHgyPADhLr-LhjW-iu1e8hD650e9nduGgJ8Bw"

{"_id":"5ef0b7fe4d067321141845fc","title":"my title","content":"my content","createdBy":"5ef0b7d54d067321141845f6","createdAt":"2020-06-22T13:54:06.873Z","updatedAt":"2020-06-22T13:54:06.873Z","__v":0}

$ curl -X POST http://localhost:3000/posts/5ef0b7fe4d067321141845fc/comments -d "{\"content\":\"my content\"}" -H "Content-Type:application/json" -H "Authorization:Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1cG4iOiJoYW50c3kiLCJzdWIiOiI1ZWYwYjdkNTRkMDY3MzIxMTQxODQ1ZjYiLCJlbWFpbCI6ImhhbnRzeUBleGFtcGxlLmNvbSIsInJvbGVzIjpbIlVTRVIiXSwiaWF0IjoxNTkyODM0MDE3LCJleHAiOjE1OTI4Mzc2MTd9.Jx53KIWHgyPADhLr-LhjW-iu1e8hD650e9nduGgJ8Bw"

{"_id":"5ef0b8414d067321141845fd","post":"5ef0b7fe4d067321141845fc","content":"my content","createdBy":"5ef0b7d54d067321141845f6","createdAt":"2020-06-22T13:55:13.822Z","updatedAt":"2020-06-22T13:55:13.822Z","__v":0}

$ curl http://localhost:3000/posts/5ef0b7fe4d067321141845fc/comments
[{"_id":"5ef0b8414d067321141845fd","content":"my content","createdBy":"5ef0b7d54d067321141845f6","createdAt":"2020-06-22T13:55:13.822Z","updatedAt":"2020-06-22T13:55:13.822Z","__v":0}]

```

## One last thing

After the cleanup, we no longer need the `@nestjs/mongoose` dependency, so let's remove it.

```bash
npm uninstall --save @nestjs/mongoose
```

Grab [the source code from my GitHub](https://github.com/hantsy/nestjs-sample) and switch to the branch [feat/model](https://github.com/hantsy/nestjs-sample/blob/feat/model).
