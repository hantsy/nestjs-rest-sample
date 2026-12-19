import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '../../prisma/generated/prisma/client.js';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import { PrismaService } from '../prisma/prisma.service';
import { PostService } from './post.service';
import type { CreatePostDto } from './dto/create-post.dto';

const TEST_USER_ID = '605c39f4-bcf8-4cd7-9943-9011605c39f4';

describe('PostService', () => {
  let service: PostService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostService,
        {
          provide: PrismaService,
          useValue: {
            post: {
              findMany: vi.fn(),
              findUnique: vi.fn(),
              create: vi.fn(),
              update: vi.fn(),
              delete: vi.fn(),
              deleteMany: vi.fn(),
            },
            comment: {
              findMany: vi.fn(),
              create: vi.fn(),
              deleteMany: vi.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<PostService>(PostService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('findAll should return all posts', async () => {
    const posts = [
      { id: '1', title: 'Generate a NestJS project', content: 'content' },
      { id: '2', title: 'Create CRUD RESTful APIs', content: 'content' },
      { id: '3', title: 'Connect to PostgreSQL', content: 'content' },
    ];
    vi.spyOn(prisma.post, 'findMany').mockResolvedValue(posts as any);

    const data = await service.findAll();
    expect(data.length).toBe(3);
    expect(prisma.post.findMany).toHaveBeenCalled();

    const result = await service.findAll('Generate', 0, 10);
    expect(result.length).toBe(3);
    expect(prisma.post.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { title: { contains: 'Generate', mode: 'insensitive' } },
        skip: 0,
        take: 10,
      }),
    );
  });

  describe('findById', () => {
    it('if exists return one post', async () => {
      const found = {
        id: '1',
        title: 'Generate a NestJS project',
        content: 'content',
      };
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(found as any);

      const data = await service.findById('1');
      expect(data.id).toBe('1');
      expect(data.title).toEqual('Generate a NestJS project');
    });

    it('if not found throw a NotFoundException', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);

      await expect(service.findById('1')).rejects.toThrow(NotFoundException);
    });
  });

  it('should save post attributing it to the current user', async () => {
    const toCreated = {
      title: 'test title',
      content: 'test content',
    } as CreatePostDto;

    vi.spyOn(prisma.post, 'create').mockResolvedValue({
      id: '1',
      ...toCreated,
    } as any);

    const data = await service.save(toCreated, TEST_USER_ID);
    expect(data.id).toBe('1');
    expect(prisma.post.create).toHaveBeenCalledWith({
      data: { ...toCreated, createdById: TEST_USER_ID },
    });
  });

  describe('update', () => {
    const toUpdated = { title: 'test title', content: 'test content' };
    const author = {
      id: TEST_USER_ID,
      roles: [Role.USER],
    } as unknown as UserPrincipal;
    const admin = {
      id: 'admin-id',
      roles: [Role.USER, Role.ADMIN],
    } as unknown as UserPrincipal;
    const stranger = {
      id: 'someone-else',
      roles: [Role.USER],
    } as unknown as UserPrincipal;

    it('perform update if post exists and the caller is the author', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({
        id: '1',
        createdById: TEST_USER_ID,
      } as any);
      vi.spyOn(prisma.post, 'update').mockResolvedValue({ id: '1' } as any);

      const data = await service.update('1', toUpdated, author);
      expect(data).toBeTruthy();
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: { ...toUpdated, updatedById: TEST_USER_ID },
      });
    });

    it('allow an ADMIN to update a post owned by someone else', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({
        id: '1',
        createdById: TEST_USER_ID,
      } as any);
      vi.spyOn(prisma.post, 'update').mockResolvedValue({ id: '1' } as any);

      await service.update('1', toUpdated, admin);
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: expect.objectContaining({ updatedById: 'admin-id' }),
      });
    });

    it('throw ForbiddenException POST_NOT_AUTHOR for a non-author USER', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({
        id: '1',
        createdById: TEST_USER_ID,
      } as any);

      await expect(
        service.update('1', toUpdated, stranger),
      ).rejects.toMatchObject({
        status: 403,
        response: { errorCode: 'POST_NOT_AUTHOR' },
      });
      expect(prisma.post.update).not.toHaveBeenCalled();
    });

    it('treat an authorless post (seeded data) as admin-only', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({
        id: '1',
        createdById: null,
      } as any);

      await expect(service.update('1', toUpdated, author)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.post.update).not.toHaveBeenCalled();
    });

    it('throw a NotFoundException if post not exists', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);

      await expect(service.update('1', toUpdated, author)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.post.update).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('perform delete if post exists, removing comments first', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({ id: '1' } as any);
      const deleteManySpy = vi
        .spyOn(prisma.comment, 'deleteMany')
        .mockResolvedValue({ count: 1 } as any);
      const deleteSpy = vi
        .spyOn(prisma.post, 'delete')
        .mockResolvedValue({ id: '1' } as any);

      const data = await service.deleteById('1');
      expect(data).toBeTruthy();
      expect(deleteManySpy).toHaveBeenCalledWith({ where: { postId: '1' } });
      expect(deleteSpy).toHaveBeenCalledWith({ where: { id: '1' } });
    });

    it('throw a NotFoundException if post not exists', async () => {
      vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);

      await expect(service.deleteById('anystring')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.post.delete).not.toHaveBeenCalled();
    });
  });

  it('should delete all posts', async () => {
    vi.spyOn(prisma.comment, 'deleteMany').mockResolvedValue({
      count: 0,
    } as any);
    vi.spyOn(prisma.post, 'deleteMany').mockResolvedValue({ count: 2 } as any);

    const data = await service.deleteAll();
    expect(data).toBeTruthy();
  });

  it('should create comment attributing it to the current user', async () => {
    const comment = { content: 'test' };
    const TEST_ID = '605c39f4-bcf8-4cd7-9943-9011605c39f4';
    vi.spyOn(prisma.post, 'findUnique').mockResolvedValue({
      id: TEST_ID,
    } as any);
    const createSpy = vi.spyOn(prisma.comment, 'create').mockResolvedValue({
      id: 'c1',
      ...comment,
      postId: TEST_ID,
    } as any);

    const result = await service.createCommentFor(
      TEST_ID,
      comment,
      TEST_USER_ID,
    );
    expect(result.content).toEqual('test');
    expect(createSpy).toHaveBeenCalledWith({
      data: { content: 'test', postId: TEST_ID, createdById: TEST_USER_ID },
    });
  });

  it('should throw NotFoundException when commenting on a missing post', async () => {
    vi.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);

    await expect(
      service.createCommentFor('missing', { content: 'test' }, TEST_USER_ID),
    ).rejects.toThrow(NotFoundException);
  });

  it('should get comments of post', async () => {
    const TEST_ID = '605c39f4-bcf8-4cd7-9943-9011605c39f4';
    vi.spyOn(prisma.comment, 'findMany').mockResolvedValue([
      { id: 'c1', content: 'content', postId: TEST_ID },
    ] as any);

    const result = await service.commentsOf(TEST_ID);
    expect(result.length).toBe(1);
    expect(result[0].content).toEqual('content');
    expect(prisma.comment.findMany).toHaveBeenCalledWith({
      where: { postId: TEST_ID },
      include: { createdBy: { select: { id: true, username: true } } },
      orderBy: { createdAt: 'asc' },
    });
  });
});
