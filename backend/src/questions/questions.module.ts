import { Module } from '@nestjs/common';
import { ExamsModule } from '../exams/exams.module';
import { QuestionsController } from './questions.controller';
import { QuestionsService } from './questions.service';

@Module({
  // ExamsModule export `ExamSubjectStatsService` — QuestionsService cần để
  // trigger recompute khi câu hỏi đổi topicId (Phase A).
  imports: [ExamsModule],
  controllers: [QuestionsController],
  providers: [QuestionsService],
})
export class QuestionsModule {}
