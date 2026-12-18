import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { hash } from 'bcrypt';
import { lastValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../../prisma/generated/prisma/client.js';
import { SendgridService } from '../sendgrid/sendgrid.service';
import type { RegisterDto } from './dto/register.dto';
import type { User } from '../../prisma/generated/prisma/client.js';

/**
 * Prisma has no model hooks (the ../server variant hashes passwords in a
 * Mongoose `pre('save')` hook), so `register` hashes explicitly with the same
 * cost factor, 12. Verification lives in `AuthService.validateUser`.
 */
export const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sendgridService: SendgridService,
  ) {}

  /**
   * Returns the matching user row, including the password hash for the auth
   * path.
   * @throws {NotFoundException} USER_NOT_FOUND when the username is unknown.
   */
  async findByUsername(username: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { username } });

    if (!user) {
      throw new NotFoundException(`user:${username} was not found`, {
        errorCode: 'USER_NOT_FOUND',
      });
    }

    return user;
  }

  async existsByUsername(username: string): Promise<boolean> {
    const count = await this.prisma.user.count({ where: { username } });
    return count > 0;
  }

  async existsByEmail(email: string): Promise<boolean> {
    const count = await this.prisma.user.count({ where: { email } });
    return count > 0;
  }

  /**
   * Creates the user with a bcrypt-hashed password and sends a welcome email.
   * Delivery is best-effort: a SendGrid failure is logged and swallowed so
   * registration still returns the created user. Database creation errors
   * propagate unchanged.
   *
   * SendGrid manages its own email templates, so in a real deployment prefer a
   * `templateId` over inline text/html. For a microservice, publish this to a
   * message broker and let a separate consumer send the mail.
   */
  async register(data: RegisterDto): Promise<User> {
    const user = await this.prisma.user.create({
      data: {
        ...data,
        password: await hash(data.password, BCRYPT_SALT_ROUNDS),
        roles: [Role.USER],
      },
    });

    try {
      await lastValueFrom(
        this.sendgridService.send({
          to: data.email,
          subject: 'Welcome to Nestjs Sample',
          text: `Welcome, ${data.firstName} ${data.lastName}!`,
          html: `<strong>Welcome, ${data.firstName} ${data.lastName}!</strong>`,
        }),
      );
    } catch (err: unknown) {
      this.logger.error(`sending welcome email failed: ${String(err)}`);
    }

    return user;
  }

  /**
   * Returns the matching user, including authored posts as `posts` when
   * withPosts is true (mirroring the virtual field of the ../server variant).
   * @throws {NotFoundException} USER_NOT_FOUND when the id is unknown.
   */
  async findById(id: string, withPosts: boolean = false) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        posts: withPosts
          ? {
              orderBy: { createdAt: 'desc' },
              include: {
                _count: { select: { comments: true } },
              },
            }
          : false,
      },
    });

    if (!user) {
      throw new NotFoundException(`user:${id} was not found`, {
        errorCode: 'USER_NOT_FOUND',
      });
    }

    return user;
  }
}
