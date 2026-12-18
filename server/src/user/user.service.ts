import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EMPTY, from, Observable, of } from 'rxjs';
import { catchError, map, mergeMap, throwIfEmpty } from 'rxjs/operators';
import { RoleType } from '../shared/enum/role-type.enum';
import { USER_MODEL } from '../database/database.constants';
import { User, UserMethods } from '../database/user.model';
import type { UserModel } from '../database/user.model';
import { SendgridService } from '../sendgrid/sendgrid.service';
import { RegisterDto } from './register.dto';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    @Inject(USER_MODEL) private readonly userModel: UserModel,
    private readonly sendgridService: SendgridService,
  ) {}

  /**
   * Emits the matching user with password comparison methods, or errors with
   * NotFoundException (USER_NOT_FOUND) if absent. Database query errors
   * propagate through the observable unchanged.
   */
  findByUsername(username: string): Observable<User & UserMethods> {
    return from(this.userModel.findOne({ username }).exec()).pipe(
      mergeMap((p) => (p ? of(p) : EMPTY)),
      throwIfEmpty(
        () =>
          new NotFoundException(`user:${username} was not found`, {
            errorCode: 'USER_NOT_FOUND',
          }),
      ),
    );
  }

  // since mongoose 6.2, `Model.exists` is chagned to return a lean document with `_id` or `null`
  existsByUsername(username: string): Observable<boolean> {
    return from(this.userModel.exists({ username }).exec()).pipe(
      map((exists) => exists != null),
    );
  }

  existsByEmail(email: string): Observable<boolean> {
    return from(this.userModel.exists({ email }).exec()).pipe(
      map((exists) => exists != null),
    );
  }

  /**
   * Creates the user and sends a welcome email. Delivery is best-effort: a
   * SendGrid failure is logged and swallowed so registration still emits the
   * created user. Database creation errors propagate unchanged.
   *
   * SendGrid manages its own email templates, so in a real deployment prefer a
   * `templateId` over inline text/html. For a microservice, publish this to a
   * message broker and let a separate consumer send the mail.
   */
  register(data: RegisterDto): Observable<User> {
    const created = from(
      this.userModel.create({
        ...data,
        roles: [RoleType.USER],
      }),
    );

    return created.pipe(
      mergeMap((user) =>
        this.sendgridService
          .send({
            to: data.email,
            subject: 'Welcome to Nestjs Sample',
            text: `Welcome, ${data.firstName} ${data.lastName}!`,
            html: `<strong>Welcome, ${data.firstName} ${data.lastName}!</strong>`,
          })
          .pipe(
            catchError((err: unknown) => {
              this.logger.error(`sending welcome email failed: ${String(err)}`);
              return of(null);
            }),
            map(() => user),
          ),
      ),
    );
  }

  /**
   * Emits the matching user, populating authored posts when withPosts is true.
   * Errors with NotFoundException (USER_NOT_FOUND) if absent; database query errors
   * propagate through the observable unchanged.
   */
  findById(id: string, withPosts: boolean = false): Observable<User> {
    const userQuery = this.userModel.findOne({ _id: id });
    if (withPosts) {
      userQuery.populate('posts');
    }
    return from(userQuery.exec()).pipe(
      mergeMap((p) => (p ? of(p) : EMPTY)),
      throwIfEmpty(
        () =>
          new NotFoundException(`user:${id} was not found`, {
            errorCode: 'USER_NOT_FOUND',
          }),
      ),
    );
  }
}
