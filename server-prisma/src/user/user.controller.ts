import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ParseUuidPipe } from '../shared/pipe/parse-uuid.pipe';
import { UserService } from './user.service';

@ApiTags('users')
@Controller({ path: 'users' })
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get(':id')
  @ApiQuery({
    name: 'withPosts',
    required: false,
    description: 'Include user posts',
  })
  @ApiOkResponse({ description: 'User found.' })
  @ApiNotFoundResponse({ description: 'User not found.' })
  getUser(
    @Param('id', ParseUuidPipe) id: string,
    @Query('withPosts', new DefaultValuePipe(false)) withPosts?: boolean,
  ) {
    return this.userService.findById(id, withPosts);
  }
}
