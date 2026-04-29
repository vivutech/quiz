import { Module } from '@nestjs/common';
import { TopicsFeedController } from './topics-feed.controller';
import { TopicsController } from './topics.controller';
import { TopicsService } from './topics.service';

@Module({
  controllers: [
    // Order matters: the more specific `/topics/feed/...` routes must be
    // registered before the wildcard admin `/topics/:id` route, otherwise
    // Express captures `feed` as `:id` and 404s on UUID parsing.
    TopicsFeedController,
    TopicsController,
  ],
  providers: [TopicsService],
  exports: [TopicsService],
})
export class TopicsModule {}
