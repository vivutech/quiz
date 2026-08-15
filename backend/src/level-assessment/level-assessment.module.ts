import { Module } from '@nestjs/common';
import { LevelAssessmentService } from './level-assessment.service';

@Module({
  providers: [LevelAssessmentService],
  exports: [LevelAssessmentService],
})
export class LevelAssessmentModule {}
