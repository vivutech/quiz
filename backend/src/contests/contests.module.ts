import { Module } from '@nestjs/common';
import { ExamAttemptsModule } from '../exam-attempts/exam-attempts.module';
import { ExamsModule } from '../exams/exams.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ContestsController } from './contests.controller';
import { ContestsRegistrationNotifier } from './contests-registration.notifier';
import { ContestsService } from './contests.service';

@Module({
  imports: [PrismaModule, ExamAttemptsModule, NotificationsModule, ExamsModule],
  controllers: [ContestsController],
  providers: [ContestsService, ContestsRegistrationNotifier],
  exports: [ContestsService],
})
export class ContestsModule {}
