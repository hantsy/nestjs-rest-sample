import { REQUEST } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { Model, Types } from 'mongoose';
import { lastValueFrom } from 'rxjs';

import type { AuthenticatedRequest } from '../auth/interface/authenticated-request.interface';
import { Comment } from '../database/comment.model';
import { COMMENT_MODEL, POST_MODEL } from '../database/database.constants';
import { Post } from '../database/post.model';
import { RoleType } from '../shared/enum/role-type.enum';
import { PostService } from './post.service';
import { CreatePostDto } from './create-post.dto';

describe('PostService', () => {
  let service: PostService;
  let model: Model<Post>;
  let commentModel: Model<Comment>;

  const TEST_USER_ID = new Types.ObjectId('605c39f4bcf86cd799439011');

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostService,
        {
          provide: POST_MODEL,
          useValue: {
            new: vi.fn(),
            constructor: vi.fn(),
            find: vi.fn(),
            findOne: vi.fn(),
            update: vi.fn(),
            create: vi.fn(),
            remove: vi.fn(),
            exec: vi.fn(),
            deleteMany: vi.fn(),
            deleteOne: vi.fn(),
            updateOne: vi.fn(),
            findOneAndUpdate: vi.fn(),
            findOneAndDelete: vi.fn(),
            findByIdAndDelete: vi.fn(),
          },
        },
        {
          provide: COMMENT_MODEL,
          useValue: {
            new: vi.fn(),
            constructor: vi.fn(),
            find: vi.fn(),
            findOne: vi.fn(),
            updateOne: vi.fn(),
            deleteOne: vi.fn(),
            deleteMany: vi.fn(),
            update: vi.fn(),
            create: vi.fn(),
            remove: vi.fn(),
            exec: vi.fn(),
          },
        },
        {
          provide: REQUEST,
          useValue: {
            user: {
              id: '605c39f4bcf86cd799439011',
              username: 'hantsy',
              email: 'hantsy@example.com',
              roles: [RoleType.USER],
            },
          },
        },
      ],
    }).compile();

    service = await module.resolve<PostService>(PostService);
    model = module.get<Model<Post>>(POST_MODEL);
    commentModel = module.get<Model<Comment>>(COMMENT_MODEL);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('findAll should return all posts', async () => {
    const posts = [
      {
        _id: '5ee49c3115a4e75254bb732e',
        title: 'Generate a NestJS project',
        content: 'content',
      },
      {
        _id: '5ee49c3115a4e75254bb732f',
        title: 'Create CRUD RESTful APIs',
        content: 'content',
      },
      {
        _id: '5ee49c3115a4e75254bb7330',
        title: 'Connect to MongoDB',
        content: 'content',
      },
    ];
    vi.spyOn(model, 'find').mockReturnValue({
      skip: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValueOnce(posts) as any,
        }),
      }),
    } as any);

    const data = await lastValueFrom(service.findAll());
    expect(data.length).toBe(3);
    expect(model.find).toHaveBeenCalled();

    vi.spyOn(model, 'find').mockImplementation(() => {
      return {
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValueOnce([posts[0]]),
          }),
        }),
      } as any;
    });

    const result = await lastValueFrom(service.findAll('Generate', 0, 10));
    expect(result.length).toBe(1);
    expect(model.find).toHaveBeenLastCalledWith({
      title: { $regex: '.*' + 'Generate' + '.*' },
    });
  });

  describe('findByid', () => {
    it('if exists return one post', async () => {
      const found = {
        _id: '5ee49c3115a4e75254bb732e',
        title: 'Generate a NestJS project',
        content: 'content',
      };

      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValueOnce(found) as any,
      } as any);

      const data = await lastValueFrom(service.findById('1'));
      expect(data._id).toBe('5ee49c3115a4e75254bb732e');
      expect(data.title).toEqual('Generate a NestJS project');
    });

    it('if not found throw an NotFoundException', async () => {
      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValueOnce(null) as any,
      } as any);

      try {
        await lastValueFrom(service.findById('1'));
      } catch (error) {
        expect(error).toBeDefined();
      }
    });
  });

  it('should save post', async () => {
    const toCreated = {
      title: 'test title',
      content: 'test content',
    } as unknown as CreatePostDto;

    const toReturned = {
      _id: '5ee49c3115a4e75254bb732e',
      ...toCreated,
    } as any;

    vi.spyOn(model, 'create').mockImplementation(() =>
      Promise.resolve(toReturned),
    );

    const data = await lastValueFrom(service.save(toCreated));
    expect(data._id).toBe('5ee49c3115a4e75254bb732e');
    expect(model.create).toHaveBeenCalledWith({
      ...toCreated,
      createdBy: TEST_USER_ID,
    });
    expect(model.create).toHaveBeenCalledTimes(1);
  });

  describe('update', () => {
    const POST_ID = '5ee49c3115a4e75254bb732e';
    const OTHER_USER_ID = '605c39f4bcf86cd799439099';
    const toUpdated = { title: 'test title', content: 'test content' };

    const stubExistingPost = (createdBy?: Types.ObjectId) => {
      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi
          .fn()
          .mockResolvedValue({ _id: POST_ID, title: 'old', createdBy }),
      } as any);
      vi.spyOn(model, 'findOneAndUpdate').mockReturnValue({
        exec: vi.fn().mockResolvedValue({ _id: POST_ID, ...toUpdated }),
      } as any);
    };

    it('perform update if post exists and current user is the author', async () => {
      stubExistingPost(TEST_USER_ID);

      const data = await lastValueFrom(service.update(POST_ID, toUpdated));

      expect(data).toBeTruthy();
      expect(model.findOne).toHaveBeenCalled();
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: POST_ID },
        expect.objectContaining({
          ...toUpdated,
          updatedBy: TEST_USER_ID,
        }),
        { returnDocument: 'after' },
      );
    });

    it('allow an ADMIN to update a post owned by someone else', async () => {
      stubExistingPost(OTHER_USER_ID);
      const req = (service as unknown as { req: AuthenticatedRequest }).req;
      const original = req.user.roles;
      req.user.roles = [RoleType.USER, RoleType.ADMIN];

      try {
        const data = await lastValueFrom(service.update(POST_ID, toUpdated));
        expect(data).toBeTruthy();
        expect(model.findOneAndUpdate).toHaveBeenCalled();
      } finally {
        req.user.roles = original;
      }
    });

    it('throw ForbiddenException (POST_NOT_AUTHOR) for a non-author USER', async () => {
      stubExistingPost(OTHER_USER_ID);

      await expect(
        lastValueFrom(service.update(POST_ID, toUpdated)),
      ).rejects.toMatchObject({
        status: 403,
        response: { errorCode: 'POST_NOT_AUTHOR' },
      });
      // The write must not even be attempted once authorisation fails.
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('treat an authorless post (seeded data) as admin-only', async () => {
      stubExistingPost(undefined);

      await expect(
        lastValueFrom(service.update(POST_ID, toUpdated)),
      ).rejects.toMatchObject({ status: 403 });
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('throw an NotFoundException if post not exists', async () => {
      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      } as any);

      await expect(
        lastValueFrom(service.update(POST_ID, toUpdated)),
      ).rejects.toMatchObject({
        status: 404,
        response: { errorCode: 'POST_NOT_FOUND' },
      });
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('perform delete if post exists, removing its comments first', async () => {
      const toDeleted = {
        _id: '5ee49c3115a4e75254bb732e',
        title: 'test title',
        content: 'test content',
      };
      // findById() runs first, so the existence probe needs findOne.
      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValue(toDeleted),
      } as any);
      const commentCleanup = vi.fn().mockResolvedValue({ deletedCount: 2 });
      vi.spyOn(commentModel, 'deleteMany').mockReturnValue({
        exec: commentCleanup,
      } as any);
      vi.spyOn(model, 'findByIdAndDelete').mockReturnValue({
        exec: vi.fn().mockResolvedValueOnce(toDeleted),
      } as any);

      const data = await lastValueFrom(service.deleteById('anystring'));
      expect(data).toBeTruthy();
      expect(model.findOne).toHaveBeenCalled();
      expect(commentCleanup).toHaveBeenCalled();
      expect(model.findByIdAndDelete).toHaveBeenCalled();
      // Mongo has no FK cascade, so the comment sweep is the only thing
      // preventing orphaned documents.
      expect(commentModel.deleteMany).toHaveBeenCalledWith({
        post: 'anystring',
      });
    });

    it('throw an NotFoundException if post not exists', async () => {
      // Fresh local fns: the shared model mocks already recorded calls from the
      // previous test in this describe block, so `not.toHaveBeenCalled()` on them
      // would assert on the wrong scope.
      const postDelete = vi.fn().mockResolvedValue(null);
      const commentDelete = vi.fn().mockResolvedValue({ deletedCount: 0 });
      vi.spyOn(model, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(model, 'findByIdAndDelete').mockReturnValue({
        exec: postDelete,
      } as any);
      vi.spyOn(commentModel, 'deleteMany').mockReturnValue({
        exec: commentDelete,
      } as any);

      await expect(
        lastValueFrom(service.deleteById('anystring')),
      ).rejects.toMatchObject({
        status: 404,
        response: { errorCode: 'POST_NOT_FOUND' },
      });
      // Nothing must be deleted when the post is absent.
      expect(postDelete).not.toHaveBeenCalled();
      expect(commentDelete).not.toHaveBeenCalled();
    });
  });

  it('should delete all post', async () => {
    vi.spyOn(model, 'deleteMany').mockReturnValue({
      exec: vi.fn().mockResolvedValueOnce({
        deletedCount: 1,
      }),
    } as any);

    const data = await lastValueFrom(service.deleteAll());
    expect(data).toBeTruthy();
  });

  it('should create comment ', async () => {
    const comment = { content: 'test' };
    const TEST_ID = '605c39f4bcf86cd799439011';
    const TEST_OBJ_ID = new Types.ObjectId(TEST_ID);
    const mockedCreateResult = {
      ...comment,
      post: TEST_OBJ_ID,
    } as any;
    // createCommentFor now verifies the parent post exists first, so the
    // post-model lookup has to resolve.
    vi.spyOn(model, 'findOne').mockReturnValue({
      exec: vi.fn().mockResolvedValue({ _id: TEST_OBJ_ID, title: 'a post' }),
    } as any);
    vi.spyOn(commentModel, 'create').mockImplementation((any) =>
      Promise.resolve(mockedCreateResult),
    );

    const result = await lastValueFrom(
      service.createCommentFor(TEST_ID, comment),
    );
    expect(result.content).toEqual('test');
    expect(model.findOne).toHaveBeenCalled();
    expect(commentModel.create).toHaveBeenCalledWith({
      ...comment,
      post: TEST_OBJ_ID,
      createdBy: TEST_USER_ID,
    });
  });

  it('should reject a comment for a post that does not exist', async () => {
    const createSpy = vi.fn().mockResolvedValue({} as any);
    vi.spyOn(model, 'findOne').mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    } as any);
    vi.spyOn(commentModel, 'create').mockImplementation(createSpy);

    await expect(
      lastValueFrom(
        service.createCommentFor('605c39f4bcf86cd799439011', {
          content: 'orphan',
        }),
      ),
    ).rejects.toMatchObject({
      status: 404,
      response: { errorCode: 'POST_NOT_FOUND' },
    });
    // Without the existence check this would have written a dangling comment,
    // since Mongo does not enforce the post reference.
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should get comments of post ', async () => {
    const TEST_ID = '605c39f4bcf86cd799439011';
    const TEST_OBJ_ID = new Types.ObjectId(TEST_ID);
    vi.spyOn(commentModel, 'find').mockImplementation(() => {
      return {
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([
            {
              _id: '605c3a2ebcf86cd799439012',
              content: 'content',
              post: TEST_OBJ_ID,
            },
          ] as any),
        }),
      } as any;
    });

    const result = await lastValueFrom(service.commentsOf(TEST_ID));
    expect(result.length).toBe(1);
    expect(result[0].content).toEqual('content');
    expect(commentModel.find).toHaveBeenCalledWith({ post: TEST_OBJ_ID });
  });
});
