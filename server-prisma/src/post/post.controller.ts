import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Role } from '../../prisma/generated/prisma/client.js';
import { HasRoles } from '../auth/guard/has-roles.decorator';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import type { UserPrincipal } from '../auth/interface/user-principal.interface';
import { CurrentUser } from '../shared/decorator/current-user.decorator';
import { ParseUuidPipe } from '../shared/pipe/parse-uuid.pipe';
import { createCommentSchema } from './dto/create-comment.dto';
import type { CreateCommentDto } from './dto/create-comment.dto';
import { createPostSchema } from './dto/create-post.dto';
import type { CreatePostDto } from './dto/create-post.dto';
import { PostService } from './post.service';
import { updatePostSchema } from './dto/update-post.dto';
import type { UpdatePostDto } from './dto/update-post.dto';

@ApiTags('posts')
@Controller('posts')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Get()
  @ApiQuery({ name: 'q', required: false, description: 'Search keyword' })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Page size',
    example: 10,
  })
  @ApiQuery({
    name: 'skip',
    required: false,
    description: 'Offset',
    example: 0,
  })
  @ApiOkResponse({ description: 'List of posts.' })
  getAllPosts(
    @Query('q') keyword?: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
    @Query('skip', new DefaultValuePipe(0), ParseIntPipe) skip?: number,
  ) {
    return this.postService.findAll(keyword, skip, limit);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Post found.' })
  @ApiNotFoundResponse({ description: 'Post not found.' })
  getPostById(@Param('id', ParseUuidPipe) id: string) {
    return this.postService.findById(id);
  }

  /**
   * Creates a post attributed to the current user and sends an empty 201 with
   * the post's URL in Location. Creation errors propagate.
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HasRoles(Role.USER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'Post created.' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  async createPost(
    @Body({ schema: createPostSchema }) post: CreatePostDto,
    @CurrentUser() user: UserPrincipal,
    @Res() res: Response,
  ): Promise<Response> {
    const created = await this.postService.save(post, user.id);
    return res
      .location('/posts/' + created.id)
      .status(201)
      .send();
  }

  /**
   * Updates the post and sends an empty 204.
   * @throws {NotFoundException} POST_NOT_FOUND when the id is unknown.
   */
  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HasRoles(Role.USER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Post updated.' })
  @ApiNotFoundResponse({ description: 'Post not found.' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated.' })
  @ApiForbiddenResponse({
    description: 'Not the author, and not an admin.',
  })
  async updatePost(
    @Param('id', ParseUuidPipe) id: string,
    @Body({ schema: updatePostSchema }) post: UpdatePostDto,
    @CurrentUser() user: UserPrincipal,
    @Res() res: Response,
  ): Promise<Response> {
    await this.postService.update(id, post, user);
    return res.status(204).send();
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HasRoles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Post deleted.' })
  @ApiNotFoundResponse({ description: 'Post not found.' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated.' })
  @ApiForbiddenResponse({ description: 'Admin role required.' })
  async deletePostById(
    @Param('id', ParseUuidPipe) id: string,
    @Res() res: Response,
  ): Promise<Response> {
    await this.postService.deleteById(id);
    return res.status(204).send();
  }

  /**
   * Creates a comment attributed to the current user for the supplied post id
   * and sends an empty 201 with the comment's URL in Location.
   */
  @Post(':id/comments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HasRoles(Role.USER)
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'Comment created.' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  async createCommentForPost(
    @Param('id', ParseUuidPipe) id: string,
    @Body({ schema: createCommentSchema }) data: CreateCommentDto,
    @CurrentUser() user: UserPrincipal,
    @Res() res: Response,
  ): Promise<Response> {
    const comment = await this.postService.createCommentFor(id, data, user.id);
    return res
      .location('/posts/' + id + '/comments/' + comment.id)
      .status(201)
      .send();
  }

  @Get(':id/comments')
  @ApiOkResponse({ description: 'List of comments for the post.' })
  getAllCommentsOfPost(@Param('id', ParseUuidPipe) id: string) {
    return this.postService.commentsOf(id);
  }
}
