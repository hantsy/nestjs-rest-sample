import { Logger, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { compareSync } from 'bcrypt';
import { of, throwError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../../prisma/generated/prisma/client.js';
import { SendgridService } from '../sendgrid/sendgrid.service';
import { BCRYPT_SALT_ROUNDS, UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let prisma: PrismaService & Record<string, any>;
  let sendgrid: SendgridService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: vi.fn(),
              count: vi.fn(),
              create: vi.fn(),
            },
          },
        },
        {
          provide: SendgridService,
          useValue: {
            send: vi.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    prisma = module.get<PrismaService>(PrismaService);
    sendgrid = module.get<SendgridService>(SendgridService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    const sampleData = {
      username: 'hantsy',
      email: 'hantsy@example.com',
      firstName: 'hantsy',
      lastName: 'bai',
      password: 'mysecret1',
    };

    it('should hash the password, set USER role and send the welcome mail', async () => {
      const createSpy = vi
        .spyOn(prisma.user, 'create')
        .mockResolvedValue({ id: '123' } as any);

      const sendSpy = vi
        .spyOn(sendgrid, 'send')
        .mockReturnValue(of([{} as any, {}] as [any, {}]));

      const result = await service.register(sampleData);

      expect(createSpy).toHaveBeenCalledTimes(1);
      const created = createSpy.mock.calls[0][0].data;
      expect(created.roles).toEqual([Role.USER]);
      expect(created.password).not.toBe(sampleData.password);
      expect(compareSync(sampleData.password, created.password)).toBeTruthy();
      expect(created.password.startsWith('$2b$')).toBeTruthy();
      expect(result.id).toBeDefined();
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({ to: sampleData.email }),
      );
    });

    it('should register with bcrypt cost 12', async () => {
      const createSpy = vi
        .spyOn(prisma.user, 'create')
        .mockResolvedValue({ id: '123' } as any);
      vi.spyOn(sendgrid, 'send').mockReturnValue(of([{} as any, {}] as any));

      await service.register(sampleData);
      // bcrypt hash layout: $2b$<cost>$...
      expect(createSpy.mock.calls[0][0].data.password.split('$')[2]).toBe(
        String(BCRYPT_SALT_ROUNDS),
      );
    });

    it('register still succeeds when sending the welcome email fails', async () => {
      vi.spyOn(prisma.user, 'create').mockResolvedValue({ id: '123' } as any);
      const errorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});

      vi.spyOn(sendgrid, 'send').mockReturnValue(
        throwError(() => new Error('sendgrid unreachable')),
      );

      const result = await service.register(sampleData);

      expect(result.id).toBe('123');
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('findByUsername', () => {
    it('should return user', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        username: 'hantsy',
        email: 'hantsy@example.com',
      } as any);

      const foundUser = await service.findByUsername('hantsy');
      expect(foundUser.username).toBe('hantsy');
      expect(prisma.user.findUnique).toHaveBeenLastCalledWith({
        where: { username: 'hantsy' },
      });
    });

    it('should throw NotFoundException if not found', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      await expect(service.findByUsername('hantsy')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findById', () => {
    it('return one result', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        username: 'hantsy',
        email: 'hantsy@example.com',
      } as any);

      const foundUser = await service.findById('id1');
      expect(foundUser.username).toBe('hantsy');
      expect(prisma.user.findUnique).toHaveBeenLastCalledWith({
        where: { id: 'id1' },
        include: { posts: false },
      });
    });

    it('parameter withPosts=true', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        username: 'hantsy',
        posts: [],
      } as any);

      const foundUser = await service.findById('id1', true);
      expect((foundUser as { posts?: unknown[] }).posts).toEqual([]);
      const args = vi.mocked(prisma.user.findUnique).mock.calls[0][0] as any;
      expect(args.include.posts).toBeDefined();
      expect(args.include.posts.orderBy).toEqual({ createdAt: 'desc' });
    });

    it('return a null result', async () => {
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      await expect(service.findById('id1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('existsByUsername', () => {
    it('should return true if exists ', async () => {
      const countSpy = vi.spyOn(prisma.user, 'count').mockResolvedValue(1);
      const result = await service.existsByUsername('hantsy');

      expect(countSpy).toHaveBeenCalledWith({ where: { username: 'hantsy' } });
      expect(result).toBeTruthy();
    });

    it('should return false if not exists ', async () => {
      vi.spyOn(prisma.user, 'count').mockResolvedValue(0);
      const result = await service.existsByUsername('hantsy');

      expect(result).toBeFalsy();
    });
  });

  describe('existsByEmail', () => {
    it('should return true if exists ', async () => {
      const countSpy = vi.spyOn(prisma.user, 'count').mockResolvedValue(1);
      const result = await service.existsByEmail('hantsy@example.com');

      expect(countSpy).toHaveBeenCalledWith({
        where: { email: 'hantsy@example.com' },
      });
      expect(result).toBeTruthy();
    });

    it('should return false if not exists ', async () => {
      vi.spyOn(prisma.user, 'count').mockResolvedValue(0);
      const result = await service.existsByEmail('hantsy@example.com');

      expect(result).toBeFalsy();
    });
  });
});
