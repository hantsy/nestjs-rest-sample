import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import { CurrentUser } from '../shared/decorator/current-user.decorator';

@ApiTags('profile')
@Controller()
export class ProfileController {
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Current user profile.' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated.' })
  getProfile(@CurrentUser() user: UserPrincipal): UserPrincipal {
    return user;
  }
}
