import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { hashSync } from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../../prisma/generated/prisma/client.js';
import { BCRYPT_SALT_ROUNDS } from './user.service';

@Injectable()
export class UserDataInitializerService implements OnModuleInit {
  private readonly logger = new Logger(UserDataInitializerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Wipes and reseeds the users table so every boot starts from the same data,
   * mirroring ../server. Passwords are hashed up front: unlike Mongoose, Prisma
   * has no `pre('save')` hook and `createMany` would store plaintext.
   */
  async onModuleInit(): Promise<void> {
    if (process.env.SEED_DATABASE !== 'true') return;

    this.logger.log('(UserModule) is initialized...');

    const password = hashSync('password', BCRYPT_SALT_ROUNDS);
    await this.prisma.user.deleteMany({});
    await this.prisma.user.createMany({
      data: [
        {
          username: 'hantsy',
          password,
          email: 'hantsy@example.com',
          firstName: 'Hantsy',
          lastName: 'Bai',
          roles: [Role.USER],
        },
        {
          username: 'admin',
          password,
          email: 'admin@example.com',
          firstName: 'Admin',
          lastName: 'User',
          roles: [Role.ADMIN],
        },
      ],
    });
    this.logger.log('Created users: hantsy, admin');
  }
}
