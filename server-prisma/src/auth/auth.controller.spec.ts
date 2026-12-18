import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            constructor: vi.fn(),
            login: vi.fn(),
            refreshToken: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = app.get<AuthController>(AuthController);
    authService = app.get<AuthService>(AuthService);
  });

  describe('login', () => {
    it('should return tokens', async () => {
      vi.spyOn(authService, 'login').mockResolvedValue({
        access_token: 'jwttoken',
        refresh_token: 'refreshtoken',
      });

      const token = await controller.login({
        user: { id: '1', username: 'test' },
      } as any);
      expect(token.access_token).toBe('jwttoken');
      expect(token.refresh_token).toBe('refreshtoken');
      expect(authService.login).toHaveBeenCalled();
    });

    it('should pass the authenticated user to the service', async () => {
      const user = {
        id: '1',
        username: 'test',
        email: 'test@example.com',
        roles: [],
      };
      vi.spyOn(authService, 'login').mockResolvedValue({
        access_token: 'a',
        refresh_token: 'r',
      });

      await controller.login({ user } as any);
      expect(authService.login).toHaveBeenCalledWith(user);
    });
  });

  describe('refresh', () => {
    it('should return new tokens', async () => {
      vi.spyOn(authService, 'refreshToken').mockResolvedValue({
        access_token: 'newtoken',
        refresh_token: 'newrefresh',
      });

      const result = await controller.refresh({
        refresh_token: 'oldrefreshtoken',
      });
      expect(result.access_token).toBe('newtoken');
      expect(result.refresh_token).toBe('newrefresh');
      expect(authService.refreshToken).toHaveBeenCalledWith('oldrefreshtoken');
    });

    it('should propagate UnauthorizedException from the service', async () => {
      vi.spyOn(authService, 'refreshToken').mockRejectedValue(
        new UnauthorizedException('Invalid or expired refresh token'),
      );

      await expect(
        controller.refresh({ refresh_token: 'bad' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(authService.refreshToken).toHaveBeenCalledWith('bad');
    });
  });
});
