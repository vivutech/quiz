import { Module } from '@nestjs/common';
import { GamificationModule } from '../gamification/gamification.module';
import { DailyQuestsController } from './daily-quests.controller';
import { DailyQuestsService } from './daily-quests.service';

@Module({
  imports: [GamificationModule],
  controllers: [DailyQuestsController],
  providers: [DailyQuestsService],
  exports: [DailyQuestsService],
})
export class DailyQuestsModule {}
