import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { GradeAttemptDto } from './dto/grade-attempt.dto';
import { RecordEventsDto } from './dto/record-event.dto';
import { RegisterSubmissionDto } from './dto/register-submission.dto';
import { SaveAnswersDto } from './dto/save-answers.dto';
import { ExamAttemptsService } from './exam-attempts.service';

@ApiTags('exam-attempts')
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ExamAttemptsController {
  constructor(private readonly attempts: ExamAttemptsService) {}

  @Get('attempts/stats')
  @Permissions('attempts:read')
  @ApiOperation({ summary: 'Thống kê nhanh: tỉ lệ học sinh tham gia thi' })
  stats() {
    return this.attempts.statsParticipation();
  }

  @Get('attempts/me')
  @ApiOperation({ summary: 'Lịch sử lượt thi của tôi' })
  listMine(@CurrentUser('id') userId: string) {
    return this.attempts.listMine(userId);
  }

  @Get('attempts/me/results-summary')
  @ApiOperation({
    summary: 'Phân tích kết quả học tập của tôi (overview, trend 30 ngày, theo topic/category/difficulty, recent exams)',
  })
  resultsSummary(@CurrentUser('id') userId: string) {
    return this.attempts.getResultsSummary(userId);
  }

  @Get('attempts/pending-grading')
  @Permissions('grading:read')
  @ApiOperation({ summary: 'Danh sách lượt chờ chấm tay' })
  listPendingGrading() {
    return this.attempts.listPendingGrading();
  }

  @Get('attempts/graded')
  @Permissions('grading:read')
  @ApiOperation({
    summary: 'Danh sách lượt đã chấm tay (tab "Đã chấm" trong CMS)',
  })
  listGraded(
    @CurrentUser('id') userId: string,
    @Query('graderId') graderId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    // graderId='me' → resolve thành current user; ngược lại pass through
    // (admin có thể xem của giáo viên khác). undefined = không filter.
    const resolvedGrader =
      graderId === 'me' ? userId : graderId && graderId.length > 0 ? graderId : undefined;
    return this.attempts.listGraded({
      graderId: resolvedGrader,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search: search?.trim() || undefined,
    });
  }

  @Get('attempts/:id')
  @ApiOperation({ summary: 'Chi tiết lượt thi' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.attempts.findOne(id, user.id, user.role);
  }

  @Patch('attempts/:id/grade')
  @Permissions('grading:write')
  @ApiOperation({ summary: 'Chấm điểm các attempt_details + hoàn tất lượt (COMPLETED)' })
  grade(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GradeAttemptDto,
    @CurrentUser('id') graderId: string,
  ) {
    return this.attempts.gradeAttempt(id, dto.details, graderId, dto.teacherFeedback);
  }

  @Patch('attempts/:id/feedback')
  @Permissions('grading:write')
  @ApiOperation({
    summary: 'Lưu nhận xét chung của giáo viên cho lượt thi (không đổi điểm/status)',
  })
  saveFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { teacherFeedback: string },
  ) {
    return this.attempts.saveTeacherFeedback(id, body.teacherFeedback ?? '');
  }

  @Post('exams/:examId/attempts/start')
  @Permissions('attempts:start')
  @ApiOperation({ summary: 'Bắt đầu / tiếp tục lượt thi (materialize câu)' })
  start(@Param('examId', ParseUUIDPipe) examId: string, @CurrentUser() user: AuthUser) {
    return this.attempts.start(examId, user);
  }

  @Patch('attempts/:id/answers')
  @Permissions('attempts:write')
  @ApiOperation({ summary: 'Autosave đáp án (merge answers_state)' })
  saveAnswers(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string, @Body() dto: SaveAnswersDto) {
    return this.attempts.saveAnswers(id, userId, dto.answersState);
  }

  @Post('attempts/:attemptId/submissions')
  @Permissions('attempts:write')
  @ApiOperation({ summary: 'Đăng ký file nộp (sau khi upload qua presign MinIO/S3)' })
  registerSubmission(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RegisterSubmissionDto,
  ) {
    return this.attempts.registerSubmissionFile(attemptId, userId, dto);
  }

  @Post('attempts/:id/submit')
  @Permissions('attempts:submit')
  @ApiOperation({ summary: 'Nộp bài + chấm MC' })
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.attempts.submit(id, userId);
  }

  @Get('exams/:examId/attempts')
  @Permissions('attempts:read')
  @ApiOperation({ summary: 'Danh sách lượt thi theo đề (CMS)' })
  listByExam(@Param('examId', ParseUUIDPipe) examId: string) {
    return this.attempts.listByExam(examId);
  }

  // ── Phase B — Anti-cheat event tracking ──────────────────────────────────

  @Post('attempts/:id/events')
  @ApiOperation({
    summary:
      'PB-1 — Ghi nhận batch anti-cheat events (tab hidden, fullscreen exit, ' +
      'copy/paste...). Idempotent qua clientEventId UUID. Tối đa 50 events/batch.',
  })
  recordEvents(
    @Param('id', ParseUUIDPipe) attemptId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RecordEventsDto,
  ) {
    return this.attempts.recordEvents(attemptId, userId, dto.events);
  }

  @Get('attempts/:id/events')
  @ApiOperation({
    summary:
      'PB-3 — List events theo attemptId. Student xem được lượt mình, ' +
      'teacher/admin xem mọi lượt (cho grading screen).',
  })
  listEvents(
    @Param('id', ParseUUIDPipe) attemptId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attempts.listEvents(attemptId, user);
  }
}
