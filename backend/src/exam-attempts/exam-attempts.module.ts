import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamAttemptsController } from './exam-attempts.controller';
import { ExamAttemptsService } from './exam-attempts.service';
import { LearningProfileModule } from '../learning-profile/learning-profile.module';
import { ExamsModule } from '../exams/exams.module';
import { AiGradingModule } from '../ai-grading/ai-grading.module';

@Module({
  // ExamsModule export `ExamCompositionService` — exam-attempts cần để
  // sample câu hỏi cho RANDOM_SUBJECT + RANDOM_CURATED tại attempt start.
  // AiGradingModule export AiGradingService — exam-attempts gọi sau khi
  // nộp bài để tự động chấm câu tự luận nếu Exam.aiAutoGradeEssay = true.
  imports: [LearningProfileModule, NotificationsModule, ExamsModule, AiGradingModule],
  controllers: [ExamAttemptsController],
  providers: [ExamAttemptsService],
  exports: [ExamAttemptsService],
})
export class ExamAttemptsModule {}
