import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { Period } from './leaderboards.service';
import { LeaderboardsService } from './leaderboards.service';

@ApiTags('leaderboards')
@Controller('leaderboards')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class LeaderboardsController {
  constructor(private readonly svc: LeaderboardsService) {}

  @Get('overall')
  @ApiOperation({ summary: 'Bảng xếp hạng toàn hệ thống' })
  overall(
    @CurrentUser('id') userId: string,
    @Query('period') period: string = 'all',
    @Query('departmentId') departmentId?: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number = 50,
  ) {
    const safePeriod = (['7d', '30d', 'all'] as const).includes(period as Period)
      ? (period as Period)
      : 'all';
    const safeDept = departmentId && departmentId !== 'all' ? departmentId : null;
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.svc.getOverall(userId, safePeriod, safeDept, safeLimit);
  }

  @Get('exams/:examId')
  @ApiOperation({ summary: 'Bảng xếp hạng theo đề thi' })
  byExam(
    @CurrentUser('id') userId: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Query('departmentId') departmentId?: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number = 50,
  ) {
    const safeDept = departmentId && departmentId !== 'all' ? departmentId : null;
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.svc.getByExam(userId, examId, safeDept, safeLimit);
  }

  @Get('contests/:contestId')
  @ApiOperation({ summary: 'Bảng xếp hạng cuộc thi' })
  byContest(
    @CurrentUser('id') userId: string,
    @Param('contestId', ParseUUIDPipe) contestId: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number = 50,
  ) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.svc.getByContest(userId, contestId, safeLimit);
  }

  @Get('available-exams')
  @ApiOperation({ summary: 'Danh sách đề thi có bảng xếp hạng (ít nhất 1 COMPLETED attempt)' })
  availableExams(@CurrentUser() user: AuthUser) {
    return this.svc.getAvailableExams(user);
  }

  @Get('available-contests')
  @ApiOperation({ summary: 'Danh sách cuộc thi có bảng xếp hạng' })
  availableContests() {
    return this.svc.getAvailableContests();
  }
}
