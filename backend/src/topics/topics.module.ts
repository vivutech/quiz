import { Module } from '@nestjs/common';
import { ExamsModule } from '../exams/exams.module';
import { TopicsFeedController } from './topics-feed.controller';
import { TopicsController } from './topics.controller';
import { TopicsService } from './topics.service';

@Module({
  // ExamsModule export `ExamsService` — Phase C cần inject vào
  // TopicsFeedController để trả "đề chính/đề liên quan" cho trang topic detail.
  imports: [ExamsModule],
  controllers: [
    // Two controllers split by audience: TopicsFeedController serves
    // student-facing endpoints under `/topics/feed/*`; TopicsController
    // serves admin CRUD under `/topics/*` with permission gates. They
    // don't actually collide on routes (admin uses ParseUUIDPipe on :id
    // which rejects "feed"), but keeping them as separate classes makes
    // the auth boundary obvious in code review.
    TopicsFeedController,
    TopicsController,
  ],
  providers: [TopicsService],
  exports: [TopicsService],
})
export class TopicsModule {}
