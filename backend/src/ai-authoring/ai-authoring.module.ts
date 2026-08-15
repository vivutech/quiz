import { Module } from '@nestjs/common';
import { AiGradingModule } from '../ai-grading/ai-grading.module';
import { AiAnswerVerifierService } from './ai-answer-verifier.service';
import { AiAuthoringController } from './ai-authoring.controller';
import { QuestionVariantGeneratorService } from './question-variant-generator.service';

@Module({
  imports: [AiGradingModule],
  controllers: [AiAuthoringController],
  providers: [QuestionVariantGeneratorService, AiAnswerVerifierService],
})
export class AiAuthoringModule {}
