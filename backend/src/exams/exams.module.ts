import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { LevelsModule } from '../levels/levels.module';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { ExamSubjectStatsService } from './exam-topic-stats.service';
import { ExamCompositionService } from './exam-composition.service';
import { GovernanceService } from './governance.service';

@Module({
  imports: [NotificationsModule, LevelsModule],
  controllers: [ExamsController],
  providers: [
    ExamsService,
    ExamSubjectStatsService,
    ExamCompositionService,
    GovernanceService,
  ],
  // Export:
  //   - ExamsService          → các module khác cần xem đề
  //   - ExamSubjectStatsService → QuestionsModule trigger recompute khi câu đổi topic
  //   - ExamCompositionService → AttemptsModule sample câu hỏi tại attempt start
  //   - GovernanceService      → QuestionsModule cần để wire question lifecycle
  exports: [
    ExamsService,
    ExamSubjectStatsService,
    ExamCompositionService,
    GovernanceService,
  ],
})
export class ExamsModule {}
