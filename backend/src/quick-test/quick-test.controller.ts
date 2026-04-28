import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { QuickTestService } from './quick-test.service';

@ApiTags('quick-test')
@Controller('quick-test')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QuickTestController {
  constructor(private readonly quickTest: QuickTestService) {}

  @Get('today')
  @ApiOperation({
    summary: 'Trạng thái Quick Test hôm nay (notStarted | inProgress | completed)',
  })
  today(@CurrentUser('id') userId: string) {
    return this.quickTest.getTodayStatus(userId);
  }

  @Post('start')
  @ApiOperation({
    summary:
      'Khởi tạo Quick Test 5 câu / 60s — auto pick câu theo lịch sử (1 lần/ngày)',
  })
  start(@CurrentUser('id') userId: string) {
    return this.quickTest.start(userId);
  }

  @Post(':id/finish')
  @ApiOperation({
    summary: 'Kết thúc Quick Test — chấm + bonus XP +10/câu đúng',
  })
  finish(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ) {
    return this.quickTest.finish(userId, sessionId);
  }
}
