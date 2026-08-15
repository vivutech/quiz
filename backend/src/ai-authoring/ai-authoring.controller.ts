import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { AiAnswerVerifierService } from './ai-answer-verifier.service';
import { AiVerifyDto, GenerateVariantsDto } from './dto/generate-variants.dto';
import { QuestionVariantGeneratorService } from './question-variant-generator.service';

/**
 * Phase 5 (AI authoring) — sinh biến thể câu hỏi + kiểm duyệt Lớp 1.
 * Route hang off `/questions/:id/...` (cùng resource path với
 * QuestionsController) nhưng tách controller riêng để module ai-authoring
 * độc lập, không phải sửa file questions.controller.ts vốn đã lớn.
 */
@ApiTags('questions')
@Controller('questions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiAuthoringController {
  constructor(
    private readonly variantGenerator: QuestionVariantGeneratorService,
    private readonly verifier: AiAnswerVerifierService,
  ) {}

  @Post(':id/generate-variants')
  @Permissions('questions:write')
  @ApiOperation({
    summary: 'Sinh biến thể AI từ 1 câu hỏi đã APPROVED — vào thẳng hàng đợi duyệt (IN_REVIEW)',
  })
  generateVariants(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GenerateVariantsDto) {
    return this.variantGenerator.generateVariants(id, dto.count ?? 3, dto.provider);
  }

  @Post(':id/ai-verify')
  @Permissions('questions:review')
  @ApiOperation({
    summary: 'Chạy lại kiểm duyệt Lớp 1 (AI giải lại câu, đối chiếu đáp án) cho 1 câu hỏi',
  })
  verify(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AiVerifyDto) {
    return this.verifier.verify(id, dto.provider);
  }
}
