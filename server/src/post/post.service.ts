import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Scope,
} from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Model, Types } from 'mongoose';
import { EMPTY, from, Observable, of, throwError } from 'rxjs';
import { mergeMap, throwIfEmpty } from 'rxjs/operators';
import type { AuthenticatedRequest } from '../auth/interface/authenticated-request.interface';
import { RoleType } from '../shared/enum/role-type.enum';
import { Comment } from '../database/comment.model';
import { COMMENT_MODEL, POST_MODEL } from '../database/database.constants';
import { Post } from '../database/post.model';
import { CreateCommentDto } from './create-comment.dto';
import { CreatePostDto } from './create-post.dto';
import { UpdatePostDto } from './update-post.dto';

@Injectable({ scope: Scope.REQUEST })
export class PostService {
  constructor(
    @Inject(POST_MODEL) private readonly postModel: Model<Post>,
    @Inject(COMMENT_MODEL) private readonly commentModel: Model<Comment>,
    @Inject(REQUEST) private readonly req: AuthenticatedRequest,
  ) {}

  findAll(keyword?: string, skip = 0, limit = 10): Observable<Post[]> {
    if (keyword) {
      return from(
        this.postModel
          .find({ title: { $regex: '.*' + keyword + '.*' } })
          .skip(skip)
          .limit(limit)
          .exec(),
      );
    } else {
      return from(this.postModel.find({}).skip(skip).limit(limit).exec());
    }
  }

  /**
   * Emits the matching post, or errors with NotFoundException (POST_NOT_FOUND)
   * if absent.
   * Database query errors propagate through the observable unchanged.
   */
  findById(id: string): Observable<Post> {
    return from(this.postModel.findOne({ _id: id }).exec()).pipe(
      mergeMap((p) => (p ? of(p) : EMPTY)),
      throwIfEmpty(
        () =>
          new NotFoundException(`post:${id} was not found`, {
            errorCode: 'POST_NOT_FOUND',
          }),
      ),
    );
  }

  save(data: CreatePostDto): Observable<Post> {
    const createPost: Promise<Post> = this.postModel.create({
      ...data,
      createdBy: new Types.ObjectId(this.req.user.id),
    });
    return from(createPost);
  }

  /**
   * Updates the post's supplied fields, records the current user as updatedBy,
   * and emits the updated document.
   *
   * Authorisation: only the post's author may edit it, and ADMIN may edit any
   * post. Because the author lives on the document rather than in the route,
   * the owning row has to be read before the write, so this issues a lookup
   * first and then a conditional update.
   *
   * Errors with NotFoundException (POST_NOT_FOUND) when absent, ForbiddenException
   * (POST_NOT_AUTHOR) when the caller is neither the author nor an admin, and a
   * NotFoundException (POST_NOT_FOUND) again if the document disappears between
   * the two queries. An invalid current user ID throws during ObjectId conversion
   * before an observable is returned.
   *
   * Note: posts created by the data initializers have no `createdBy`, so they are
   * editable only by ADMIN.
   */
  update(id: string, data: UpdatePostDto): Observable<Post> {
    const userId = this.req.user.id;
    const isAdmin = this.req.user.roles?.includes(RoleType.ADMIN) ?? false;

    return this.findById(id).pipe(
      mergeMap((post) => {
        const isAuthor = post.createdBy?.toString() === userId;
        if (!isAuthor && !isAdmin) {
          return throwError(
            () =>
              new ForbiddenException(
                `post:${id} can only be edited by its author`,
                { errorCode: 'POST_NOT_AUTHOR' },
              ),
          );
        }

        return from(
          this.postModel
            .findOneAndUpdate(
              { _id: id },
              {
                ...data,
                updatedBy: new Types.ObjectId(userId),
              },
              { returnDocument: 'after' },
            )
            .exec(),
        ).pipe(
          mergeMap((p) => (p ? of(p) : EMPTY)),
          throwIfEmpty(
            () =>
              new NotFoundException(`post:${id} was not found`, {
                errorCode: 'POST_NOT_FOUND',
              }),
          ),
        );
      }),
    );
  }

  /**
   * Deletes the post together with its comments, then emits the deleted post.
   *
   * Mongo has no foreign keys, so the cleanup is explicit here rather than
   * cascading at the storage layer; this mirrors ../server-prisma, whose
   * comments.post_id FK is RESTRICT and therefore has to delete children first.
   * Without this pass, deleting a post used to leave orphaned comment documents.
   *
   * Errors with NotFoundException (POST_NOT_FOUND) if absent; database errors
   * propagate through the observable unchanged.
   */
  deleteById(id: string): Observable<Post> {
    // Pass the raw id and let Mongoose cast it: building a Types.ObjectId here
    // would throw on a malformed value before the 404 path could ever run.
    return this.findById(id).pipe(
      mergeMap(() => from(this.commentModel.deleteMany({ post: id }).exec())),
      mergeMap(() =>
        from(this.postModel.findByIdAndDelete({ _id: id }).exec()),
      ),
      mergeMap((p) => (p ? of(p) : EMPTY)),
      throwIfEmpty(
        () =>
          new NotFoundException(`post:${id} was not found`, {
            errorCode: 'POST_NOT_FOUND',
          }),
      ),
    );
  }

  deleteAll(): Observable<any> {
    return from(this.postModel.deleteMany({}).exec());
  }

  //  actions for comments

  /**
   * Creates a comment attributed to the current user under the given post.
   *
   * The post is looked up first so an unknown or already-deleted id yields
   * NotFoundException (POST_NOT_FOUND) instead of silently creating a comment
   * that points at nothing -- Mongo does not enforce that reference. Same
   * behaviour as ../server-prisma, where the FK would reject it outright.
   *
   * @throws {NotFoundException} POST_NOT_FOUND when the post does not exist.
   */
  createCommentFor(id: string, data: CreateCommentDto): Observable<Comment> {
    return this.findById(id).pipe(
      mergeMap(() =>
        from(
          this.commentModel.create({
            post: new Types.ObjectId(id),
            ...data,
            createdBy: new Types.ObjectId(this.req.user.id),
          }),
        ),
      ),
    );
  }

  commentsOf(id: string): Observable<Comment[]> {
    const comments = this.commentModel
      .find({
        post: new Types.ObjectId(id),
      })
      .select('-post')
      .exec();
    return from(comments);
  }
}
