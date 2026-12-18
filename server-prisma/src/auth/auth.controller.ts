import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './guard/local-auth.guard';
import type { AuthenticatedRequest } from './interface/authenticated-request.interface';
import { refreshTokenSchema } from './dto/refresh-token.dto';
import type { LoginResponseDto } from './dto/login-response.dto';
import type { RefreshTokenDto } from './dto/refresh-token.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @UseGuards(LocalAuthGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        username: { type: 'string', example: 'hantsy' },
        password: { type: 'string', example: 'password' },
      },
    },
  })
  @ApiOkResponse({ description: 'Login successful.' })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials.' })
  async login(@Req() req: AuthenticatedRequest): Promise<LoginResponseDto> {
    return this.authService.login(req.user);
  }

  /**
   * Returns a new access/refresh token pair using the supplied refresh token.
   * Propagates INVALID_REFRESH_TOKEN authorization errors and signing failures.
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    description: 'Tokens refreshed successfully.',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired refresh token.' })
  async refresh(
    @Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto,
  ): Promise<LoginResponseDto> {
    return this.authService.refreshToken(dto.refresh_token);
  }
}
