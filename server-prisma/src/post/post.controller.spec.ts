import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { Role } from '../../prisma/generated/prisma/client.js';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import type { CreatePostDto } from './dto/create-post.dto';
import type { UpdatePostDto } from './dto/update-post.dto';
import { PostController } from './post.controller';
import { PostService } from './post.service';
import { PostServiceStub } from './post.service.stub';

function createMockResponse(): Response {
  return {
    location: vi.fn().mockReturnThis(),
    status: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

const currentUser: UserPrincipal = {
  id: '605c39f4-bcf8-4cd7-9943-9011605c39f4',
  username: 'test',
  email: 'test@example.com',
  roles: [Role.USER],
};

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

      controller = module.get<PostController>(PostController);
    });

    it('should be defined', () => {
      expect(controller).toBeDefined();
    });

    it('GET on /posts should return all posts', async () => {
      const posts = await controller.getAllPosts();
      expect(posts.length).toBe(3);
    });

    it('GET on /posts/:id should return one post ', async () => {
      const data = await controller.getPostById('1');
      expect(data.id).toEqual('1');
    });

    it('POST on /posts should save post', async () => {
      const post: CreatePostDto = {
        title: 'test title',
        content: 'test content',
      };
      const res = createMockResponse();
      const saved = await controller.createPost(post, currentUser, res);
      expect(res.location).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(saved).toBe(res);
    });

    it('PUT on /posts/:id should update the existing post', async () => {
      const post: UpdatePostDto = {
        title: 'test title',
        content: 'test content',
      };
      const res = createMockResponse();
      const data = await controller.updatePost('1', post, currentUser, res);
      expect(res.status).toHaveBeenCalledWith(204);
      expect(data).toBe(res);
    });

    it('DELETE on /posts/:id should delete post', async () => {
      const res = createMockResponse();
      const data = await controller.deletePostById('1', res);
      expect(data).toBeTruthy();
      expect(res.status).toHaveBeenCalledWith(204);
    });

    it('POST on /posts/:id/comments', async () => {
      const res = createMockResponse();
      const result = await controller.createCommentForPost(
        '5ee49c31-15a4-4e75-94bb-732e5ee49c31',
        { content: 'testcomment' },
        currentUser,
        res,
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(result).toBe(res);
    });

    it('GET on /posts/:id/comments', async () => {
      const result = await controller.getAllCommentsOfPost('testpost');

      expect(result.length).toBe(1);
    });
  });

  describe('Replace PostService in provider(useValue: fake object)', () => {
    let controller: PostController;
    const id = '5ee49c31-15a4-4e75-94bb-732e5ee49c31';

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          {
            provide: PostService,
            useValue: {
              findAll: (_keyword?: string, _skip?: number, _limit?: number) =>
                Promise.resolve([
                  { id, title: 'test title', content: 'test content' },
                ]),
            },
          },
        ],
        controllers: [PostController],
      }).compile();

      controller = module.get<PostController>(PostController);
    });

    it('should get all posts(useValue: fake object)', async () => {
      const result = await controller.getAllPosts();
      expect(result[0].id).toEqual(id);
    });
  });

  describe('Replace PostService in provider(useValue: vi mocked object)', () => {
    let controller: PostController;
    let postService: PostService;
    const id = '5ee49c31-15a4-4e75-94bb-732e5ee49c31';

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          {
            provide: PostService,
            useValue: {
              constructor: vi.fn(),
              findAll: vi
                .fn()
                .mockImplementation(
                  (_keyword?: string, _skip?: number, _limit?: number) =>
                    Promise.resolve([
                      { id, title: 'test title', content: 'test content' },
                    ]),
                ),
            },
          },
        ],
        controllers: [PostController],
      }).compile();

      controller = module.get<PostController>(PostController);
      postService = module.get<PostService>(PostService);
    });

    it('should get all posts(useValue: vi mocking)', async () => {
      const keyword = 'test';
      const result = await controller.getAllPosts(keyword, 10, 0);
      expect(result[0].id).toEqual(id);
      expect(postService.findAll).toHaveBeenCalled();
      expect(postService.findAll).toHaveBeenLastCalledWith(keyword, 0, 10);
    });
  });

  describe('Mocking PostService using vi.fn()', () => {
    let controller: PostController;
    const findAllMock = vi.fn();
    const mockedPostService = {
      findAll: findAllMock,
    } as unknown as PostService;

    beforeEach(() => {
      controller = new PostController(mockedPostService);
      findAllMock.mockReset();
    });

    it('should get all posts(vi.fn)', async () => {
      findAllMock.mockResolvedValue([
        {
          id: '5ee49c31-15a4-4e75-94bb-732e5ee49c31',
          title: 'test title',
          content: 'content',
        },
      ]);
      const result = await controller.getAllPosts('', 10, 0);
      expect(result.length).toEqual(1);
      expect(result[0].title).toBe('test title');
      expect(findAllMock).toHaveBeenCalledTimes(1);
    });
  });
});
