import { Module } from '@nestjs/common';
import { GamificationModule } from '../gamification/gamification.module';
import { PracticeSessionsModule } from '../practice-sessions/practice-sessions.module';
import { QuickTestController } from './quick-test.controller';
import { QuickTestService } from './quick-test.service';

/**
 * Quick Test — phiên 5 câu / 60 giây hằng ngày, auto-pick câu theo lịch sử.
 *
 * Reuse PracticeSession (mode=DAILY_QUEST) qua PracticeSessionsService → submit
 * answer + finish session đi qua endpoint chuẩn của practice-sessions, riêng
 * /quick-test/start và /quick-test/:id/finish có logic đặc thù (idempotency 1
 * lần/ngày, bonus XP +10/câu đúng).
 */
@Module({
  imports: [PracticeSessionsModule, GamificationModule],
  controllers: [QuickTestController],
  providers: [QuickTestService],
})
export class QuickTestModule {}
