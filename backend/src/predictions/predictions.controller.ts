import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PredictionsService } from './predictions.service';

@ApiTags('predictions')
@Controller('predictions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PredictionsController {
  constructor(private readonly svc: PredictionsService) {}

  @Get('pass-probability')
  @ApiOperation({
    summary:
      'Dự đoán % đỗ + breakdown 4 yếu tố (accuracy, consistency, topic coverage, hard accuracy)',
  })
  passProbability(
    @CurrentUser('id') userId: string,
    @Query('targetExamId') targetExamId?: string,
  ) {
    return this.svc.computePassProbability({ userId, targetExamId });
  }
}
