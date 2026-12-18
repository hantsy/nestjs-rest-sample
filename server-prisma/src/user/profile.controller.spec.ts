import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '../../prisma/generated/prisma/client.js';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import { ProfileController } from './profile.controller';

describe('ProfileController', () => {
  let controller: ProfileController;
  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [ProfileController],
    }).compile();

    controller = app.get<ProfileController>(ProfileController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return the current user principal', async () => {
    const user = {
      id: '1',
      username: 'test',
      email: 'test@example.com',
      roles: [Role.USER],
    } as UserPrincipal;
    expect(controller.getProfile(user).username).toBe('test');
  });
});
