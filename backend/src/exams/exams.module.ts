import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { ExamTopicStatsService } from './exam-topic-stats.service';

@Module({
  imports: [NotificationsModule],
  controllers: [ExamsController],
  providers: [ExamsService, ExamTopicStatsService],
  // Export ExamTopicStatsService để QuestionsModule có thể inject — khi câu
  // hỏi đổi topicId, ta cần trigger recompute trên các đề liên quan.
  exports: [ExamsService, ExamTopicStatsService],
})
export class ExamsModule {}
