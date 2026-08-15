import { Module } from '@nestjs/common';
import { LevelsModule } from '../levels/levels.module';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [LevelsModule],
  controllers: [CoursesController],
  providers: [CoursesService],
})
export class CoursesModule {}
