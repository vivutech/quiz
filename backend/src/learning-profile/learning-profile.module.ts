import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { LearningProfileController } from './learning-profile.controller';
import { LearningProfileService } from './learning-profile.service';

@Module({
  imports: [PrismaModule],
  controllers: [LearningProfileController],
  providers: [LearningProfileService],
  exports: [LearningProfileService],
})
export class LearningProfileModule {}
