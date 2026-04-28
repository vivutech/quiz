import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DailyQuestsService } from './daily-quests.service';

@ApiTags('daily-quests')
@Controller('daily-quests')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DailyQuestsController {
  constructor(private readonly svc: DailyQuestsService) {}

  @Get('today')
  @ApiOperation({
    summary: 'Quest hôm nay (auto-generate 4 quest nếu chưa có)',
  })
  today(@CurrentUser('id') userId: string) {
    return this.svc.getTodayQuests(userId);
  }
}
