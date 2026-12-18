import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { hashSync } from 'bcrypt';
import jwtConfig from '../config/jwt.config';
import { UserService } from '../user/user.service';
import { Role } from '../../prisma/generated/prisma/client.js';
import type { User } from '../../prisma/generated/prisma/client.js';
import { AuthService } from './auth.service';

// Cost 4 keeps the spec fast while exercising the real bcrypt comparison.
const PASSWORD_HASH = hashSync('password', 4);

const userRow = (overrides: Partial<User> = {}): User =>
  ({
    id: 'userid',
    username: 'test',
    email: 'hantsy@example.com',
    password: PASSWORD_HASH,
    firstName: 'Hantsy',
    lastName: 'Bai',
    roles: [Role.USER],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as unknown as User;

describe('AuthService', () => {
  let service: AuthService;
  let userService: UserService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UserService,
          useValue: {
            constructor: vi.fn(),
            findByUsername: vi.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            constructor: vi.fn(),
            signAsync: vi.fn(),
            verifyAsync: vi.fn(),
          },
        },
        {
          provide: jwtConfig.KEY,
          useValue: {
            secretKey: 'test-secret',
            expiresIn: '3600s',
            refreshSecretKey: 'test-refresh-secret',
            refreshExpiresIn: '7d',
          } as ConfigType<typeof jwtConfig>,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userService = module.get<UserService>(UserService);
    jwtService = module.get<JwtService>(JwtService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateUser', () => {
    it('if user is found and password matches', async () => {
      vi.spyOn(userService, 'findByUsername').mockResolvedValue(userRow());

      const data = await service.validateUser('test', 'password');
      expect(data.username).toBe('test');
      expect(data.email).toBe('hantsy@example.com');
      expect(data.roles).toEqual([Role.USER]);
      expect(userService.findByUsername).toHaveBeenCalledWith('test');
    });

    it('if user is found but pass is mismatched', async () => {
      vi.spyOn(userService, 'findByUsername').mockResolvedValue(userRow());

      await expect(service.validateUser('test', 'password001')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should propagate lookup errors unchanged (USER_NOT_FOUND)', async () => {
      vi.spyOn(userService, 'findByUsername').mockRejectedValue(
        new NotFoundException('user:test was not found', {
          errorCode: 'USER_NOT_FOUND',
        }),
      );

      await expect(service.validateUser('test', 'password')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should default roles to an empty array when user has none', async () => {
      vi.spyOn(userService, 'findByUsername').mockResolvedValue(
        userRow({ roles: [] }),
      );

      const data = await service.validateUser('test', 'password');
      expect(data).toEqual({
        id: 'userid',
        username: 'test',
        email: 'hantsy@example.com',
        roles: [],
      });
    });
  });

  describe('login', () => {
    it('should return access_token and refresh_token', async () => {
      vi.spyOn(jwtService, 'signAsync')
        .mockResolvedValueOnce('access-token-value')
        .mockResolvedValueOnce('refresh-token-value');

      const data = await service.login({
        username: 'test',
        id: '_id',
        email: 'hantsy@example.com',
        roles: [Role.USER],
      });
      expect(data.access_token).toBe('access-token-value');
      expect(data.refresh_token).toBe('refresh-token-value');
      expect(jwtService.signAsync).toHaveBeenCalledTimes(2);
    });

    it('should sign the refresh token with the refresh secret and expiry', async () => {
      const signSpy = vi
        .spyOn(jwtService, 'signAsync')
        .mockResolvedValueOnce('a')
        .mockResolvedValueOnce('r');

      await service.login({
        username: 'test',
        id: '_id',
        email: 'hantsy@example.com',
        roles: [Role.USER],
      });

      const payload = {
        upn: 'test',
        sub: '_id',
        email: 'hantsy@example.com',
        roles: [Role.USER],
      };
      expect(signSpy).toHaveBeenNthCalledWith(1, payload);
      expect(signSpy).toHaveBeenNthCalledWith(2, payload, {
        secret: 'test-refresh-secret',
        expiresIn: '7d',
      });
    });
  });

  describe('refreshToken', () => {
    it('should return new tokens when refresh token is valid', async () => {
      vi.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        upn: 'test',
        sub: '_id',
        email: 'hantsy@example.com',
        roles: [Role.USER],
      });
      vi.spyOn(jwtService, 'signAsync')
        .mockResolvedValueOnce('new-access-token')
        .mockResolvedValueOnce('new-refresh-token');

      const data = await service.refreshToken('valid-refresh-token');
      expect(data.access_token).toBe('new-access-token');
      expect(data.refresh_token).toBe('new-refresh-token');
      expect(jwtService.verifyAsync).toHaveBeenCalledWith(
        'valid-refresh-token',
        { secret: 'test-refresh-secret' },
      );
    });

    it('should reject with UnauthorizedException when verification fails', async () => {
      vi.spyOn(jwtService, 'verifyAsync').mockRejectedValue(
        new Error('jwt expired'),
      );
      const signSpy = vi.spyOn(jwtService, 'signAsync');

      await expect(service.refreshToken('expired-token')).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.refreshToken('expired-token')).rejects.toThrow(
        'Invalid or expired refresh token',
      );
      expect(signSpy).not.toHaveBeenCalled();
    });

    it('should build new tokens from the refresh token claims', async () => {
      vi.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        upn: 'alice',
        sub: 'alice-id',
        email: 'alice@example.com',
        roles: [Role.ADMIN],
      });
      const signSpy = vi
        .spyOn(jwtService, 'signAsync')
        .mockResolvedValueOnce('a')
        .mockResolvedValueOnce('r');

      const data = await service.refreshToken('valid');
      expect(data).toEqual({ access_token: 'a', refresh_token: 'r' });
      expect(signSpy).toHaveBeenNthCalledWith(1, {
        upn: 'alice',
        sub: 'alice-id',
        email: 'alice@example.com',
        roles: [Role.ADMIN],
      });
      expect(userService.findByUsername).not.toHaveBeenCalled();
    });
  });
});
