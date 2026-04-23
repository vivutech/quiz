import { Module } from '@nestjs/common';
import { ExamAttemptsModule } from '../exam-attempts/exam-attempts.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ContestsController } from './contests.controller';
import { ContestsService } from './contests.service';

@Module({
  imports: [PrismaModule, ExamAttemptsModule],
  controllers: [ContestsController],
  providers: [ContestsService],
  exports: [ContestsService],
})
export class ContestsModule {}
