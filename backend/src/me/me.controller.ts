import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { MeService } from './me.service';

/**
 * Endpoints "/me/*" — gộp aggregation dành cho học viên (current user).
 */
@ApiTags('me')
@Controller('me')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get('courses')
  @ApiOperation({ summary: 'Khoá học của tôi' })
  courses(@CurrentUser('id') userId: string) {
    return this.me.listCourses(userId);
  }

  @Get('classes')
  @ApiOperation({ summary: 'Lớp học của tôi' })
  classes(@CurrentUser('id') userId: string) {
    return this.me.listClasses(userId);
  }

  @Get('classes/:classId/feed')
  @ApiOperation({ summary: 'Feed (tuần hiện tại + upcoming) của 1 lớp' })
  classFeed(
    @CurrentUser('id') userId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
  ) {
    return this.me.getClassFeed(userId, classId);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'Tổng hợp bài giao của tôi (xuyên các lớp)' })
  @ApiQuery({ name: 'status', required: false, enum: ['upcoming', 'overdue', 'done', 'all'] })
  assignments(
    @CurrentUser('id') userId: string,
    @Query('status') status?: 'upcoming' | 'overdue' | 'done' | 'all',
  ) {
    return this.me.listAssignments(userId, status ?? 'all');
  }
}
