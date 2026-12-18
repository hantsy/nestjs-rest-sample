import { Injectable, NotFoundException } from '@nestjs/common';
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

  /**
   * @throws {NotFoundException} POST_NOT_FOUND when the id is unknown.
   */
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

  /**
   * Creates a post attributed to `userId` as `createdById`, mirroring the
   * `createdBy` field of the ../server variant.
   */
  async save(data: CreatePostDto, userId: string) {
    return this.prisma.post.create({
      data: { ...data, createdById: userId },
    });
  }

  /**
   * Updates the post's supplied fields and records `userId` as `updatedById`.
   * @throws {NotFoundException} POST_NOT_FOUND when the id is unknown.
   */
  async update(id: string, data: UpdatePostDto, userId: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });

    if (!post) {
      throw new NotFoundException(`post:${id} was not found`, {
        errorCode: 'POST_NOT_FOUND',
      });
    }

    return this.prisma.post.update({
      where: { id },
      data: { ...data, updatedById: userId },
    });
  }

  /**
   * Deletes the post and its comments (the comments.post_id FK is RESTRICT, so
   * children must go first, unlike ../server which leaves comments orphaned).
   * @throws {NotFoundException} POST_NOT_FOUND when the id is unknown.
   */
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

  // Comment actions
  /**
   * Creates a comment attributed to `userId` for the supplied post id.
   * @throws {NotFoundException} POST_NOT_FOUND when the parent post is unknown
   * (../server skips this check; Prisma's NOT NULL FK requires it).
   */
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
