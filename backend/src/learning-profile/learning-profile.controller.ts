import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { LearningProfileService } from './learning-profile.service';

function canViewOtherProfile(viewer: AuthUser, targetUserId: string): boolean {
  if (viewer.id === targetUserId) return true;
  const p = new Set((viewer.permissions ?? []).map(String));
  return p.has('users:read') || p.has('attempts:read') || p.has('grading:read');
}

function canViewCourseAnalytics(viewer: AuthUser): boolean {
  const p = new Set((viewer.permissions ?? []).map(String));
  return p.has('departments:read') || p.has('attempts:read') || p.has('users:read') || p.has('grading:read');
}

@ApiTags('learning-profile')
@Controller('learning-profile')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class LearningProfileController {
  constructor(private readonly learning: LearningProfileService) {}

  @Get('me')
  @ApiOperation({ summary: 'Phân tích nhanh kết quả làm bài (chủ đề / loại câu / độ khó) — bản thân' })
  getMine(@CurrentUser('id') userId: string) {
    return this.learning.getProfile(userId);
  }

  @Get('me/recommendations')
  @ApiOperation({ summary: 'Gợi ý câu luyện & đề liên quan (theo phân tích) — bản thân' })
  getRecommendationsMine(@CurrentUser('id') userId: string) {
    return this.learning.getRecommendations(userId);
  }

  @Post('me/practice-attempts/start')
  @ApiOperation({ summary: 'Tạo lượt luyện tập cá nhân hoá (theo phân tích) — bản thân' })
  startPracticeMine(
    @CurrentUser('id') userId: string,
    @Body() body: { countPerTopic?: number } | undefined,
  ) {
    return this.learning.startPersonalizedPracticeAttempt(userId, body?.countPerTopic);
  }

  @Get('users/:userId/recommendations')
  @ApiOperation({
    summary: 'Gợi ý câu luyện & đề theo phân tích (users:read, attempts:read, hoặc grading:read)',
  })
  getRecommendationsForUser(@Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() user: AuthUser) {
    if (!canViewOtherProfile(user, userId)) {
      throw new ForbiddenException('Không có quyền xem gợi ý cho học viên này');
    }
    return this.learning.getRecommendations(userId);
  }

  @Get('users/:userId')
  @ApiOperation({
    summary: 'Phân tích nhanh theo userId (giáo vụ/ quản trị: users:read, attempts:read, hoặc grading:read)',
  })
  getForUser(@Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() user: AuthUser) {
    if (!canViewOtherProfile(user, userId)) {
      throw new ForbiddenException('Không có quyền xem phân tích của học viên này');
    }
    return this.learning.getProfile(userId);
  }

  @Post('users/:userId/practice-attempts/start')
  @ApiOperation({
    summary: 'Tạo lượt luyện tập cá nhân hoá theo userId (users:read, attempts:read, hoặc grading:read)',
  })
  startPracticeForUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthUser,
    @Body() body: { countPerTopic?: number } | undefined,
  ) {
    if (!canViewOtherProfile(user, userId)) {
      throw new ForbiddenException('Không có quyền tạo lượt luyện tập cho học viên này');
    }
    return this.learning.startPersonalizedPracticeAttempt(userId, body?.countPerTopic);
  }

  @Get('departments/:departmentId/overview')
  @ApiOperation({ summary: 'Tổng quan phân tích học tập theo khoá học (?days=7|30|90&examId=...) — alias backward-compat' })
  getDepartmentOverview(
    @Param('departmentId', ParseUUIDPipe) departmentId: string,
    @Query('days') days: string | undefined,
    @Query('examId') examId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!canViewCourseAnalytics(user)) {
      throw new ForbiddenException('Không có quyền xem thống kê theo khoá học');
    }
    const d = days ? Number(days) : 30;
    return this.learning.getCourseOverview(departmentId, d, examId);
  }

  @Get('courses/:courseId/overview')
  @ApiOperation({ summary: 'Tổng quan phân tích học tập theo khoá học (?days=7|30|90&examId=...)' })
  getCourseOverview(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('days') days: string | undefined,
    @Query('examId') examId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!canViewCourseAnalytics(user)) {
      throw new ForbiddenException('Không có quyền xem thống kê theo khoá học');
    }
    const d = days ? Number(days) : 30;
    return this.learning.getCourseOverview(courseId, d, examId);
  }
}
