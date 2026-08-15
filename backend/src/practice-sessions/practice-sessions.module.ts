import { Module } from '@nestjs/common';
import { DailyQuestsModule } from '../daily-quests/daily-quests.module';
import { GamificationModule } from '../gamification/gamification.module';
import { MasteryModule } from '../mastery/mastery.module';
import { LevelsModule } from '../levels/levels.module';
import { PracticeBrowseController } from './practice-browse.controller';
import { PracticeBrowseService } from './practice-browse.service';
import { PracticeSessionsController } from './practice-sessions.controller';
import { PracticeSessionsService } from './practice-sessions.service';

@Module({
  imports: [MasteryModule, DailyQuestsModule, GamificationModule, LevelsModule],
  controllers: [PracticeSessionsController, PracticeBrowseController],
  providers: [PracticeSessionsService, PracticeBrowseService],
  exports: [PracticeSessionsService],
})
export class PracticeSessionsModule {}
