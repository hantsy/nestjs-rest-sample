import { Module } from '@nestjs/common';
import { PostDataInitializerService } from './post-data-initializer.service';
import { PostController } from './post.controller';
import { PostService } from './post.service';

@Module({
  controllers: [PostController],
  providers: [PostService, PostDataInitializerService],
})
export class PostModule {}
