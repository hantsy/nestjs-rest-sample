import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { User } from '../../prisma/generated/prisma/client.js';
import { RegisterController } from './register.controller';
import type { RegisterDto } from './dto/register.dto';
import { UserService } from './user.service';

describe('Register Controller', () => {
  let controller: RegisterController;
  let service: UserService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RegisterController],
      providers: [
        {
          provide: UserService,
          useValue: {
            register: vi.fn(),
            existsByUsername: vi.fn(),
            existsByEmail: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<RegisterController>(RegisterController);
    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should throw ConflictException when username is existed', async () => {
      const existsByUsernameSpy = vi
        .spyOn(service, 'existsByUsername')
        .mockResolvedValue(true);
      const existsByEmailSpy = vi
        .spyOn(service, 'existsByEmail')
        .mockResolvedValue(true);
      const saveSpy = vi
        .spyOn(service, 'register')
        .mockResolvedValue({} as User);

      const responseMock = {
        location: vi.fn().mockReturnThis(),
        status: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
      } as any;

      await expect(
        controller.register(
          { username: 'hantsy', email: 'hantsy@example.com' } as RegisterDto,
          responseMock,
        ),
      ).rejects.toThrow(ConflictException);
      expect(existsByUsernameSpy).toHaveBeenCalledWith('hantsy');
      expect(existsByEmailSpy).not.toHaveBeenCalled();
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when email is existed', async () => {
      const existsByUsernameSpy = vi
        .spyOn(service, 'existsByUsername')
        .mockResolvedValue(false);
      const existsByEmailSpy = vi
        .spyOn(service, 'existsByEmail')
        .mockResolvedValue(true);
      const saveSpy = vi
        .spyOn(service, 'register')
        .mockResolvedValue({} as User);

      const responseMock = {
        location: vi.fn().mockReturnThis(),
        status: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
      } as any;

      await expect(
        controller.register(
          { username: 'hantsy', email: 'hantsy@example.com' } as RegisterDto,
          responseMock,
        ),
      ).rejects.toThrow(ConflictException);
      expect(existsByUsernameSpy).toHaveBeenCalledWith('hantsy');
      expect(existsByEmailSpy).toHaveBeenCalledWith('hantsy@example.com');
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('should save when username and email are available', async () => {
      const existsByUsernameSpy = vi
        .spyOn(service, 'existsByUsername')
        .mockResolvedValue(false);
      const existsByEmailSpy = vi
        .spyOn(service, 'existsByEmail')
        .mockResolvedValue(false);
      const saveSpy = vi
        .spyOn(service, 'register')
        .mockResolvedValue({ id: '123' } as unknown as User);

      const responseMock = {
        location: vi.fn().mockReturnThis(),
        status: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
      } as any;

      const locationSpy = vi.spyOn(responseMock, 'location');
      const statusSpy = vi.spyOn(responseMock, 'status');
      const sendSpy = vi.spyOn(responseMock, 'send');

      await controller.register(
        { username: 'hantsy', email: 'hantsy@example.com' } as RegisterDto,
        responseMock,
      );

      expect(existsByUsernameSpy).toHaveBeenCalledWith('hantsy');
      expect(existsByEmailSpy).toHaveBeenCalledWith('hantsy@example.com');
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(locationSpy).toHaveBeenCalledWith('/users/123');
      expect(statusSpy).toHaveBeenCalledWith(201);
      expect(sendSpy).toHaveBeenCalled();
    });
  });
});
