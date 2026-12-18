import { Module } from '@nestjs/common';
import { SendgridModule } from '../sendgrid/sendgrid.module';
import { ProfileController } from './profile.controller';
import { RegisterController } from './register.controller';
import { UserDataInitializerService } from './user-data-initializer.service';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [SendgridModule],
  providers: [UserService, UserDataInitializerService],
  exports: [UserService],
  controllers: [ProfileController, UserController, RegisterController],
})
export class UserModule {}
