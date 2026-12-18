import { randomUUID } from 'node:crypto';
import { PostService } from './post.service';

// To unite the method signature of the mocked PostServiceStub and PostService,
// `implements Pick<PostService, keyof PostService>` is used instead of writing
// an extra interface. Method return types are derived from the real service via
// ReturnType<PostService['...']> so they stay in sync when the Prisma `include`
// shapes change, and in-memory fixtures are cast through `unknown` because they
// only carry the fields the controller specs assert on.
// see: https://dev.to/jonrimmer/typesafe-mocking-in-typescript-3b50
// also see: https://www.typescriptlang.org/docs/handbook/utility-types.html#picktk
export class PostServiceStub implements Pick<PostService, keyof PostService> {
  private posts = [
    {
      id: '5ee49c31-15a4-4e75-94bb-732e5ee49c31',
      title: 'Generate a NestJS project',
      content: 'content',
    },
    {
      id: '5ee49c31-15a4-4e75-94bb-732f5ee49c31',
      title: 'Create CRUD RESTful APIs',
      content: 'content',
    },
    {
      id: '5ee49c31-15a4-4e75-94bb-73305ee49c31',
      title: 'Connect to PostgreSQL',
      content: 'content',
    },
  ];

  private comments = [
    {
      id: '6ee49c31-15a4-4e75-94bb-732e6ee49c31',
      postId: '5ee49c31-15a4-4e75-94bb-732e5ee49c31',
      content: 'comment of post',
    },
  ];

  async findAll(): Promise<Awaited<ReturnType<PostService['findAll']>>> {
    return this.posts as unknown as Awaited<ReturnType<PostService['findAll']>>;
  }

  async findById(
    id: string,
  ): Promise<Awaited<ReturnType<PostService['findById']>>> {
    const { title, content } = this.posts[0];
    return { id, title, content } as unknown as Awaited<
      ReturnType<PostService['findById']>
    >;
  }

  async save(): Promise<Awaited<ReturnType<PostService['save']>>> {
    return { id: randomUUID() } as unknown as Awaited<
      ReturnType<PostService['save']>
    >;
  }

  async update(
    id: string,
  ): Promise<Awaited<ReturnType<PostService['update']>>> {
    return { id } as unknown as Awaited<ReturnType<PostService['update']>>;
  }

  async deleteById(
    id: string,
  ): Promise<Awaited<ReturnType<PostService['deleteById']>>> {
    return {
      id,
      title: 'test title',
      content: 'content',
    } as unknown as Awaited<ReturnType<PostService['deleteById']>>;
  }

  async deleteAll(): Promise<Awaited<ReturnType<PostService['deleteAll']>>> {
    this.posts = [];
    this.comments = [];
    return { count: 0 };
  }

  async createCommentFor(): Promise<
    Awaited<ReturnType<PostService['createCommentFor']>>
  > {
    return { id: randomUUID() } as unknown as Awaited<
      ReturnType<PostService['createCommentFor']>
    >;
  }

  async commentsOf(): Promise<Awaited<ReturnType<PostService['commentsOf']>>> {
    return this.comments as unknown as Awaited<
      ReturnType<PostService['commentsOf']>
    >;
  }
}
