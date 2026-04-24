import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  /** Export service để các module khác (exams, exam-attempts…) emit notification. */
  exports: [NotificationsService],
})
export class NotificationsModule {}
