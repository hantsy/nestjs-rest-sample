import { Body, ConflictException, Controller, Post, Res } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { registerSchema } from './dto/register.dto';
import type { RegisterDto } from './dto/register.dto';
import { UserService } from './user.service';

@ApiTags('auth')
@Controller('register')
export class RegisterController {
  constructor(private readonly userService: UserService) {}

  /**
   * Checks username and email availability, then creates a user and sends an
   * empty 201 with the user's URL in Location.
   * @throws {ConflictException} USERNAME_EXISTS or EMAIL_EXISTS when a check
   * finds a match. Lookup and user creation errors propagate unchanged.
   */
  @Post()
  @ApiCreatedResponse({ description: 'User registered successfully.' })
  @ApiConflictResponse({ description: 'Username or email already exists.' })
  async register(
    @Body({ schema: registerSchema }) registerDto: RegisterDto,
    @Res() res: Response,
  ): Promise<Response> {
    const { username, email } = registerDto;

    const existsByUsername = await this.userService.existsByUsername(username);
    if (existsByUsername) {
      throw new ConflictException(`username:${username} is existed`, {
        errorCode: 'USERNAME_EXISTS',
      });
    }

    const existsByEmail = await this.userService.existsByEmail(email);
    if (existsByEmail) {
      throw new ConflictException(`email:${email} is existed`, {
        errorCode: 'EMAIL_EXISTS',
      });
    }

    const user = await this.userService.register(registerDto);
    return res
      .location('/users/' + user.id)
      .status(201)
      .send();
  }
}
