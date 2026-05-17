import { Module } from '@nestjs/common';
import { CourseWeeklyPlansController } from './course-weekly-plans.controller';
import { CourseWeeklyPlansService } from './course-weekly-plans.service';

@Module({
  controllers: [CourseWeeklyPlansController],
  providers: [CourseWeeklyPlansService],
  exports: [CourseWeeklyPlansService],
})
export class CourseWeeklyPlansModule {}
