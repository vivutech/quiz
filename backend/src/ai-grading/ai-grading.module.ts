import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AiGradingController } from './ai-grading.controller';
import { AiGradingService } from './ai-grading.service';

@Module({
  imports: [PrismaModule],
  controllers: [AiGradingController],
  providers: [AiGradingService],
  exports: [AiGradingService],
})
export class AiGradingModule {}
