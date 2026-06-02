import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ExamAttemptStatus, ExamType } from '@prisma/client';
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

  // ── Quản lý lượt thi tổng (admin) ────────────────────────────────────────

  @Get('attempts')
  @Permissions('grading:read')
  @ApiOperation({
    summary:
      'Quản lý lượt thi tổng — lọc đa chiều (status, type, examId, userId, ' +
      'classId, from, to, preview, search) + phân trang. Lưới an toàn phủ mọi trạng thái.',
  })
  @ApiQuery({ name: 'status', required: false, description: 'CSV: IN_PROGRESS,SUBMITTED,PENDING_GRADING,COMPLETED,EXPIRED' })
  @ApiQuery({ name: 'type', required: false, description: 'CSV: PRACTICE,MOCK,CONTEST,USER_CUSTOM' })
  @ApiQuery({ name: 'examId', required: false })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'preview', required: false, description: 'hide (mặc định) | only | all' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  listAttempts(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('examId') examId?: string,
    @Query('userId') userId?: string,
    @Query('classId') classId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('preview') preview?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const validStatus = Object.values(ExamAttemptStatus);
    const validType = Object.values(ExamType);
    const parseCsv = (v: string | undefined, valid: readonly string[]) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter((s) => valid.includes(s))
        : undefined;

    // preview: 'only' → chỉ preview; 'all' → tất cả; mặc định ẩn preview.
    const previewMode =
      preview === 'only' ? true : preview === 'all' ? null : false;

    return this.attempts.listAttempts({
      status: parseCsv(status, validStatus) as ExamAttemptStatus[] | undefined,
      type: parseCsv(type, validType) as ExamType[] | undefined,
      examId: examId || undefined,
      userId: userId || undefined,
      classId: classId || undefined,
      from: from || null,
      to: to || null,
      preview: previewMode,
      search: search?.trim() || undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('attempts/:id/finalize')
  @Permissions('grading:write')
  @ApiOperation({
    summary:
      'Hoàn tất lượt đang kẹt (PENDING_GRADING/SUBMITTED) khi mọi câu đã có điểm ' +
      '→ cộng điểm + COMPLETED. Idempotent.',
  })
  finalize(@Param('id', ParseUUIDPipe) id: string) {
    return this.attempts.finalizeAttempt(id);
  }

  @Delete('attempts/:id')
  @Permissions('grading:write')
  @ApiOperation({ summary: 'Xóa lượt PREVIEW (chỉ isPreview=true) — dọn bài thử của giáo viên.' })
  deletePreview(@Param('id', ParseUUIDPipe) id: string) {
    return this.attempts.deletePreviewAttempt(id);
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
