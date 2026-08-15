import { Module } from '@nestjs/common';
import { ExamsModule } from '../exams/exams.module';
import { PlacementController } from './placement.controller';
import { PlacementService } from './placement.service';

@Module({
  imports: [ExamsModule],
  controllers: [PlacementController],
  providers: [PlacementService],
})
export class PlacementModule {}
