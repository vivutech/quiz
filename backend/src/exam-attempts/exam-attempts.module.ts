import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamAttemptsController } from './exam-attempts.controller';
import { ExamAttemptsService } from './exam-attempts.service';
import { LearningProfileModule } from '../learning-profile/learning-profile.module';
import { ExamsModule } from '../exams/exams.module';
import { AiGradingModule } from '../ai-grading/ai-grading.module';
import { LevelsModule } from '../levels/levels.module';
import { LevelAssessmentModule } from '../level-assessment/level-assessment.module';

@Module({
  // ExamsModule export `ExamCompositionService` — exam-attempts cần để
  // sample câu hỏi cho RANDOM_SUBJECT + RANDOM_CURATED tại attempt start.
  // AiGradingModule export AiGradingService — exam-attempts gọi sau khi
  // nộp bài để tự động chấm câu tự luận nếu Exam.aiAutoGradeEssay = true.
  // LevelsModule export LevelsService — resolve Level hiện tại của user
  // trong course để gate ExamLevelScope (Phase 2).
  // LevelAssessmentModule export LevelAssessmentService — áp dụng kết quả
  // đề LEVEL_ASSESSMENT (Phase 3) mỗi khi attempt chuyển COMPLETED.
  imports: [
    LearningProfileModule,
    NotificationsModule,
    ExamsModule,
    AiGradingModule,
    LevelsModule,
    LevelAssessmentModule,
  ],
  controllers: [ExamAttemptsController],
  providers: [ExamAttemptsService],
  exports: [ExamAttemptsService],
})
export class ExamAttemptsModule {}
